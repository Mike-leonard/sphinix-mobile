// @vitest-environment node
import { describe, it, expect } from 'vitest';
import nextConfig from '@/next.config.mjs';

describe('Issue 9: Next.js Image Allow-List and Security Headers', () => {
  it('restricts images.remotePatterns to explicit HTTPS-only hostnames (no wildcards, no HTTP)', () => {
    const patterns = nextConfig.images?.remotePatterns || [];
    expect(patterns.length).toBeGreaterThan(0);

    for (const pattern of patterns) {
      expect(pattern.protocol).toBe('https');
      expect(pattern.hostname).not.toBe('**');
      expect(pattern.hostname).not.toContain('*');
    }

    const hosts = patterns.map((p) => p.hostname);
    expect(hosts).toContain('pub-fb6b9173bbf24740b72182da0d2a5b08.r2.dev');
    expect(hosts).toContain('images.samsung.com');
  });

  it('configures CSP, X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy, and HSTS', async () => {
    const headerRules = await nextConfig.headers();
    expect(Array.isArray(headerRules)).toBe(true);
    expect(headerRules.length).toBeGreaterThan(0);

    const globalRule = headerRules.find((r) => r.source === '/(.*)');
    expect(globalRule).toBeDefined();

    const byKey = Object.fromEntries(globalRule.headers.map((h) => [h.key, h.value]));
    expect(byKey['X-Content-Type-Options']).toBe('nosniff');
    expect(byKey['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(byKey['X-Frame-Options']).toBe('DENY');
    expect(byKey['Permissions-Policy']).toContain('camera=()');
    expect(byKey['Strict-Transport-Security']).toContain('max-age=');
    expect(byKey['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(byKey['Content-Security-Policy']).toContain("object-src 'none'");
  });
});
