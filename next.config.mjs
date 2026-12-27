import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function extractHostname(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const cleaned = rawUrl.trim().replace(/^["']|["']$/g, '').split(/\s+/)[0];
  if (!cleaned) return null;
  try {
    const withProto = cleaned.startsWith('http://') || cleaned.startsWith('https://')
      ? cleaned
      : `https://${cleaned}`;
    return new URL(withProto).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function buildAllowedImageHostnames() {
  const hostnames = new Set([
    'sphinix.xyz',
    'pub-fb6b9173bbf24740b72182da0d2a5b08.r2.dev',
    'images.unsplash.com',
    'res.cloudinary.com',
    'images.samsung.com',
    'risorsec.tim.it',
    'rukminim2.flixcart.com',
    'www.prezzoforte.it',
  ]);

  const r2Host = extractHostname(process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN);
  if (r2Host && r2Host !== '**') hostnames.add(r2Host);

  const r2AccountId = (process.env.CLOUDFLARE_R2_ACCOUNT_ID || '').trim();
  if (r2AccountId && /^[a-zA-Z0-9_-]+$/.test(r2AccountId)) {
    hostnames.add(`${r2AccountId}.r2.cloudflarestorage.com`);
  }

  const extraHosts = (process.env.NEXT_PUBLIC_ALLOWED_IMAGE_HOSTS || '')
    .split(',')
    .map((h) => extractHostname(h))
    .filter((h) => h && h !== '**' && !h.includes('*'));

  for (const h of extraHosts) {
    hostnames.add(h);
  }

  return Array.from(hostnames);
}

const isProduction = process.env.NODE_ENV === 'production';

const cspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline'${isProduction ? '' : " 'unsafe-eval'"} https://challenges.cloudflare.com https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self' https://*.supabase.co https://challenges.cloudflare.com https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com",
  "frame-src 'self' https://challenges.cloudflare.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com",
  ...(isProduction ? ['upgrade-insecure-requests'] : []),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: cspDirectives },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.resolve(__dirname),
  agentRules: false,
  images: {
    remotePatterns: buildAllowedImageHostnames().map((hostname) => ({
      protocol: 'https',
      hostname,
    })),
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/sitemap.xml',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' },
        ],
      },
      {
        source: '/api/search-index',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' },
        ],
      },
      {
        source: '/dashboard/:path*',
        headers: [
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
    ];
  },
};

export default nextConfig;
