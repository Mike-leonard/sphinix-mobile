import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { upsertUserEmailVerified } from '@/queries/users';
import { sanitizeSafeRedirectPath } from '@/lib/security/redirect';

function getOrigin(request) {
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, '');
  }
  if (process.env.BASE_URL) {
    return process.env.BASE_URL.replace(/\/$/, '');
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (
    forwardedHost &&
    /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(forwardedHost) &&
    (forwardedProto === 'http' || forwardedProto === 'https')
  ) {
    return `${forwardedProto}://${forwardedHost}`.replace('0.0.0.0', 'localhost');
  }

  const requestUrl = new URL(request.url);
  return requestUrl.origin.replace('0.0.0.0', 'localhost');
}

export async function GET(request) {
  const origin = getOrigin(request);
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const safeNext = sanitizeSafeRedirectPath(requestUrl.searchParams.get('next'), origin);

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data?.session?.user) {
      const user = data.session.user;

      try {
        const dbUser = await upsertUserEmailVerified(user);

        if (safeNext) {
          return NextResponse.redirect(`${origin}${safeNext}`);
        } else if (['Admin', 'Moderator', 'ContentWriter'].includes(dbUser.role)) {
          return NextResponse.redirect(`${origin}/dashboard`);
        } else {
          return NextResponse.redirect(`${origin}/`);
        }
      } catch (err) {
        console.error('Error updating emailVerified in Prisma:', err?.message || err);
      }
    }
  }

  if (safeNext) {
    return NextResponse.redirect(`${origin}${safeNext}`);
  }
  return NextResponse.redirect(`${origin}/`);
}
