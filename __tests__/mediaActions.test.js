// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isBlockedIp,
  validateExternalMediaUrl,
  detectMediaMimeFromMagicBytes,
  safeFetchExternalMedia,
  MAX_IMAGE_BYTES,
} from '@/lib/security/media-url-validator';

describe('Issue 5: Media URL SSRF, Size Cap, and Magic-Byte Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isBlockedIp', () => {
    it('blocks private, loopback, link-local, metadata, and reserved IPv4/IPv6 addresses', () => {
      const blocked = [
        '127.0.0.1',
        '127.0.1.1',
        '10.0.0.1',
        '172.16.0.1',
        '172.31.255.254',
        '192.168.1.1',
        '169.254.169.254',
        '100.64.0.1',
        '0.0.0.0',
        '224.0.0.1',
        '255.255.255.255',
        '::1',
        '::',
        'fe80::1',
        'fc00::1',
        'fd12:3456::1',
        '::ffff:127.0.0.1',
        '::ffff:169.254.169.254',
        '::ffff:a9fe:a9fe',
      ];
      for (const ip of blocked) {
        expect(isBlockedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
      }
    });

    it('allows publicly routable IPv4 and IPv6 addresses', () => {
      expect(isBlockedIp('1.1.1.1')).toBe(false);
      expect(isBlockedIp('8.8.8.8')).toBe(false);
      expect(isBlockedIp('104.16.132.229')).toBe(false);
      expect(isBlockedIp('2606:4700:4700::1111')).toBe(false);
    });
  });

  describe('validateExternalMediaUrl', () => {
    const publicLookup = vi.fn().mockResolvedValue([{ address: '104.16.132.229', family: 4 }]);
    const privateLookup = vi.fn().mockResolvedValue([{ address: '169.254.169.254', family: 4 }]);

    it('rejects http, file, non-443 ports, credentials, and localhost', async () => {
      await expect(validateExternalMediaUrl('http://example.com/a.jpg', publicLookup)).rejects.toThrow(/HTTPS/i);
      await expect(validateExternalMediaUrl('file:///etc/passwd', publicLookup)).rejects.toThrow(/HTTPS/i);
      await expect(validateExternalMediaUrl('https://user:pass@example.com/a.jpg', publicLookup)).rejects.toThrow(/credentials/i);
      await expect(validateExternalMediaUrl('https://example.com:8443/a.jpg', publicLookup)).rejects.toThrow(/ports/i);
      await expect(validateExternalMediaUrl('https://localhost/a.jpg', publicLookup)).rejects.toThrow(/internal/i);
      await expect(validateExternalMediaUrl('https://169.254.169.254/latest/meta-data', publicLookup)).rejects.toThrow(/private|non-public/i);
    });

    it('rejects public-looking domain resolving to private/metadata IP via DNS', async () => {
      await expect(validateExternalMediaUrl('https://rebind.evil.test/img.png', privateLookup)).rejects.toThrow(/private|non-public/i);
    });

    it('accepts valid HTTPS URL resolving to a public IP', async () => {
      const validated = await validateExternalMediaUrl('https://cdn.example.com/phone.png', publicLookup);
      expect(validated).toBe('https://cdn.example.com/phone.png');
    });
  });

  describe('detectMediaMimeFromMagicBytes', () => {
    it('detects PNG, JPEG, WebP, GIF, and MP4 signatures', () => {
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
      const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
      const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
      const gif = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00', 'binary');
      const mp4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

      expect(detectMediaMimeFromMagicBytes(png)).toEqual({ mime: 'image/png', ext: 'png' });
      expect(detectMediaMimeFromMagicBytes(jpeg)).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
      expect(detectMediaMimeFromMagicBytes(webp)).toEqual({ mime: 'image/webp', ext: 'webp' });
      expect(detectMediaMimeFromMagicBytes(gif)).toEqual({ mime: 'image/gif', ext: 'gif' });
      expect(detectMediaMimeFromMagicBytes(mp4)).toEqual({ mime: 'video/mp4', ext: 'mp4' });
    });

    it('rejects SVG, HTML, and script payloads even if disguised', () => {
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const html = Buffer.from('<!DOCTYPE html><html><body><script>alert(1)</script></body></html>');
      expect(detectMediaMimeFromMagicBytes(svg)).toBeNull();
      expect(detectMediaMimeFromMagicBytes(html)).toBeNull();
    });
  });

  describe('safeFetchExternalMedia', () => {
    const publicLookup = vi.fn().mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);

    it('blocks redirects to private/metadata hosts', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        })
      );

      await expect(
        safeFetchExternalMedia('https://example.com/redir', { fetchFn: mockFetch, lookupFn: publicLookup })
      ).rejects.toThrow(/HTTPS/i);
    });

    it('blocks SVG content-type and spoofed HTML payloads', async () => {
      const svgFetch = vi.fn().mockResolvedValue(
        new Response('<svg></svg>', {
          status: 200,
          headers: { 'content-type': 'image/svg+xml' },
        })
      );
      await expect(
        safeFetchExternalMedia('https://example.com/icon.svg', { fetchFn: svgFetch, lookupFn: publicLookup })
      ).rejects.toThrow(/Unsupported media content type/i);

      const spoofedFetch = vi.fn().mockResolvedValue(
        new Response('<html><body>XSS</body></html>', {
          status: 200,
          headers: { 'content-type': 'image/jpeg' },
        })
      );
      await expect(
        safeFetchExternalMedia('https://example.com/spoof.jpg', { fetchFn: spoofedFetch, lookupFn: publicLookup })
      ).rejects.toThrow(/magic-byte/i);
    });

    it('enforces streaming size cap when response exceeds limit without Content-Length', async () => {
      const bigChunk = new Uint8Array(MAX_IMAGE_BYTES + 1024);
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(bigChunk);
          controller.close();
        },
      });
      const bigFetch = vi.fn().mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        })
      );

      await expect(
        safeFetchExternalMedia('https://example.com/huge.png', { fetchFn: bigFetch, lookupFn: publicLookup })
      ).rejects.toThrow(/maximum allowed size/i);
    });

    it('accepts valid PNG response and returns verified MIME and ext', async () => {
      const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
      const okFetch = vi.fn().mockResolvedValue(
        new Response(validPng, {
          status: 200,
          headers: { 'content-type': 'image/jpeg' }, // Even if upstream lies about PNG vs JPEG, magic bytes win!
        })
      );

      const res = await safeFetchExternalMedia('https://example.com/photo.jpg', {
        fetchFn: okFetch,
        lookupFn: publicLookup,
      });
      expect(res.contentType).toBe('image/png');
      expect(res.ext).toBe('png');
      expect(res.buffer.length).toBe(validPng.length);
    });
  });
});
