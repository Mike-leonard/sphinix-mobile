import dns from 'dns';
import net from 'net';

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const FETCH_TIMEOUT_MS = 15_000;
export const MAX_REDIRECTS = 3;

export const ALLOWED_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

/**
 * Checks whether an IPv4 address belongs to a private, loopback, link-local,
 * CGNAT, multicast, broadcast, or otherwise non-routable range.
 */
function isBlockedIPv4(ip) {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved/broadcast

  return false;
}

/**
 * Expands and checks IPv6 addresses, including IPv4-mapped IPv6 (::ffff:x.x.x.x or ::ffff:xxxx:xxxx).
 */
export function isBlockedIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return true;
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const version = net.isIP(ip);

  if (version === 4) {
    return isBlockedIPv4(ip);
  }
  if (version !== 6) {
    return true;
  }

  // Handle IPv4-mapped dotted form ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice('::ffff:'.length);
    if (net.isIP(tail) === 4) {
      return isBlockedIPv4(tail);
    }
    // Hex form ::ffff:7f00:1 or ::ffff:a9fe:a9fe
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isBlockedIPv4(ipv4);
      }
    }
  }

  // Unspecified or loopback
  if (ip === '::' || ip === '::1') return true;

  // Normalize first hextet to inspect prefix
  const firstSegment = ip.split(':')[0];
  if (firstSegment) {
    const firstVal = parseInt(firstSegment, 16);
    if (!Number.isNaN(firstVal)) {
      if ((firstVal & 0xfe00) === 0xfc00) return true; // fc00::/7 Unique Local (ULA)
      if ((firstVal & 0xffc0) === 0xfe80) return true; // fe80::/10 Link-local
      if ((firstVal & 0xff00) === 0xff00) return true; // ff00::/8 Multicast
      if (firstVal === 0x0064 && ip.startsWith('64:ff9b:')) return true; // 64:ff9b::/96 NAT64
      if (firstVal === 0x0100) return true; // 100::/64 Discard
      if (firstVal === 0x2001 && ip.startsWith('2001:db8:')) return true; // Documentation
    }
  }

  return false;
}

/**
 * Validates that a remote URL uses HTTPS on standard port 443 and resolves exclusively
 * to publicly routable IP addresses (protecting against SSRF and cloud metadata access).
 */
export async function validateExternalMediaUrl(rawUrl, lookupFn = dns.promises.lookup) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Valid media URL is required');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid media URL format');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS media URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  if (parsed.port && parsed.port !== '443') {
    throw new Error('Non-standard HTTPS ports are not allowed');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Private or internal hostnames are not allowed');
  }

  // Direct IP literal check
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Requests to private or non-public IP addresses are blocked');
    }
    return parsed.toString();
  }

  // DNS resolution check (all A/AAAA records)
  let records;
  try {
    records = await lookupFn(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Failed to resolve media host DNS');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('Media host resolved to no IP addresses');
  }

  for (const record of records) {
    if (!record?.address || isBlockedIp(record.address)) {
      throw new Error('Media host resolves to a private or non-public IP address');
    }
  }

  return parsed.toString();
}

/**
 * Inspects file magic bytes to determine verified image/video MIME type.
 * Explicitly rejects HTML, SVG, JavaScript, XML, and unknown binary payloads.
 */
export function detectMediaMimeFromMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // Reject XML / SVG / HTML payloads defensively right away
  const headText = buffer.subarray(0, Math.min(buffer.length, 256)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<script')
  ) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // GIF: GIF87a or GIF89a
  const ascii6 = buffer.subarray(0, 6).toString('ascii');
  if (ascii6 === 'GIF87a' || ascii6 === 'GIF89a') {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // WebM (EBML): 1A 45 DF A3
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { mime: 'video/webm', ext: 'webm' };
  }

  // ISO BMFF containers (AVIF, MP4, QuickTime MOV): offset 4..8 === 'ftyp'
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const majorBrand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (majorBrand === 'avif' || majorBrand === 'avis') {
      return { mime: 'image/avif', ext: 'avif' };
    }
    if (majorBrand === 'qt  ') {
      return { mime: 'video/quicktime', ext: 'mov' };
    }
    const mp4Brands = ['isom', 'iso2', 'iso5', 'iso6', 'mp41', 'mp42', 'm4v ', 'avc1', 'dash', 'msnv'];
    if (mp4Brands.includes(majorBrand)) {
      return { mime: 'video/mp4', ext: 'mp4' };
    }
  }

  return null;
}

/**
 * Fetches an external media URL safely with:
 * - HTTPS + DNS private-IP SSRF checks on the initial URL and every redirect hop
 * - Request timeout via AbortController
 * - Content-Type allow-list check
 * - Streaming download with strict byte size cap (prevents OOM)
 * - Magic-byte verification
 */
export async function safeFetchExternalMedia(mediaUrl, { fetchFn = fetch, lookupFn = dns.promises.lookup } = {}) {
  let currentUrl = await validateExternalMediaUrl(mediaUrl, lookupFn);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let response = null;

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
      response = await fetchFn(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'SphinixMobileMediaFetcher/1.0',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,video/mp4,video/webm,video/quicktime;q=0.9,*/*;q=0.1',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirect response missing Location header');
        }
        if (redirectCount === MAX_REDIRECTS) {
          throw new Error('Too many redirects while fetching media');
        }
        const nextUrl = new URL(location, currentUrl).toString();
        currentUrl = await validateExternalMediaUrl(nextUrl, lookupFn);
        continue;
      }

      break;
    }

    if (!response || !response.ok) {
      throw new Error(`Failed to download media from URL (HTTP Status: ${response?.status ?? 'unknown'})`);
    }

    const rawContentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (rawContentType && !ALLOWED_MEDIA_MIMES.has(rawContentType)) {
      throw new Error(`Unsupported media content type: ${rawContentType}`);
    }

    const isVideo = rawContentType.startsWith('video/');
    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredLength = parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        throw new Error(`Media file exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`);
      }
    }

    // Stream response body with strict size cap
    let buffer;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            throw new Error(`Media file exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`);
          }
          chunks.push(Buffer.from(value));
        }
      }
      buffer = Buffer.concat(chunks, totalBytes);
    } else {
      const arr = await response.arrayBuffer();
      if (arr.byteLength > maxBytes) {
        throw new Error(`Media file exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))}MB)`);
      }
      buffer = Buffer.from(arr);
    }

    if (!buffer || buffer.length === 0) {
      throw new Error('Downloaded media file is empty');
    }

    const detected = detectMediaMimeFromMagicBytes(buffer);
    if (!detected || !ALLOWED_MEDIA_MIMES.has(detected.mime)) {
      throw new Error('Downloaded file failed image/video magic-byte validation');
    }

    // Enforce image size cap if upstream omitted Content-Type and magic bytes reveal image
    if (detected.mime.startsWith('image/') && buffer.length > MAX_IMAGE_BYTES) {
      throw new Error(`Image exceeds maximum allowed size (${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))}MB)`);
    }

    return {
      buffer,
      contentType: detected.mime,
      ext: MIME_TO_EXT[detected.mime] || detected.ext,
      finalUrl: currentUrl,
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('Media download timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
