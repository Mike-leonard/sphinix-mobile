// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sanitizeSafeRedirectPath } from '@/lib/security/redirect';
import { GET } from '@/app/api/auth/callback/route';

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      exchangeCodeForSession: vi.fn().mockResolvedValue({
        data: { session: { user: { id: 'u1', email: 'a@example.com' } } },
        error: null,
      }),
    },
  }),
}));

vi.mock('@/queries/users', () => ({
  upsertUserEmailVerified: vi.fn().mockResolvedValue({ id: 'u1', role: 'Normal' }),
}));

describe('Issue 8: Auth Callback Open Redirect Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_BASE_URL = 'https://sphinix.xyz';
  });

  it('rejects @evil.example, protocol-relative, backslash, absolute URL, and control-char payloads', () => {
    const attacks = [
      '@evil.example',
      '//evil.example',
      '///evil.example',
      '/\\evil.example',
      '\\evil.example',
      'https://evil.example/phish',
      'http://evil.example',
      'javascript:alert(1)',
      '/reset-password\r\nSet-Cookie: a=b',
      '   ',
      '',
      null,
    ];

    for (const payload of attacks) {
      expect(sanitizeSafeRedirectPath(payload, 'https://sphinix.xyz'), `Payload: ${payload}`).toBeNull();
    }
  });

  it('allows valid single-slash relative paths with query strings or hashes', () => {
    expect(sanitizeSafeRedirectPath('/reset-password', 'https://sphinix.xyz')).toBe('/reset-password');
    expect(sanitizeSafeRedirectPath('/dashboard/phones?page=2#top', 'https://sphinix.xyz')).toBe(
      '/dashboard/phones?page=2#top'
    );
  });

  it('blocks open redirect in GET /api/auth/callback when next=@evil.example', async () => {
    const req = new Request('https://sphinix.xyz/api/auth/callback?code=abc&next=@evil.example');
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://sphinix.xyz/');
  });

  it('redirects to valid relative path in GET /api/auth/callback when next=/reset-password', async () => {
    const req = new Request('https://sphinix.xyz/api/auth/callback?code=abc&next=/reset-password');
    const res = await GET(req);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://sphinix.xyz/reset-password');
  });
});
