/**
 * Validates a relative post-auth redirect target (`next` query parameter).
 * Allows ONLY single-leading-slash relative paths on the same origin.
 * Rejects `@evil.example`, `//evil.example`, `/\evil.example`, `https://evil.example`,
 * javascript: URIs, and control characters.
 *
 * @param {string|null|undefined} rawNext
 * @param {string} origin - Trusted site origin (e.g. 'https://sphinix.xyz')
 * @returns {string|null} Safe relative path (pathname + search + hash) or null if invalid
 */
export function sanitizeSafeRedirectPath(rawNext, origin = 'https://sphinix.xyz') {
  if (!rawNext || typeof rawNext !== 'string') return null;

  const trimmed = rawNext.trim();
  if (!trimmed) return null;

  // Reject control characters and backslashes (browsers normalize `\` to `/` in URLs)
  if (/[\x00-\x1f\x7f\\]/.test(trimmed)) return null;

  // Must start with a single `/` (never `//`, `@`, or an external scheme)
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;

  try {
    const trustedOrigin = new URL(origin).origin;
    const resolved = new URL(trimmed, trustedOrigin);
    if (resolved.origin !== trustedOrigin) return null;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
}
