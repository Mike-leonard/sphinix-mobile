import DOMPurify from 'isomorphic-dompurify';

const BASE_ALLOWED_TAGS = [
  'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's',
  'blockquote', 'code', 'pre', 'a', 'img',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'hr', 'span', 'div', 'figure', 'figcaption', 'sup', 'sub',
];

const BASE_ALLOWED_ATTR = [
  'href', 'target', 'rel', 'src', 'alt', 'title',
  'width', 'height', 'class', 'colspan', 'rowspan', 'loading',
];

const VIDEO_ALLOWED_TAGS = ['video', 'source'];
const VIDEO_ALLOWED_ATTR = ['autoplay', 'loop', 'muted', 'playsinline', 'poster', 'type'];

// Allow only safe http(s), mailto, tel, relative paths (not protocol-relative //), or fragment links
const SAFE_URI_REGEXP = /^(?:(?:https?|mailto|tel):|\/(?!\/)|#)/i;

/**
 * Sanitizes rich HTML content (device descriptions, blog articles, AI HTML previews)
 * using DOMPurify with an explicit allow-list of tags, attributes, and safe URI schemes.
 */
export function sanitizeRichHtml(dirtyHtml, { allowVideo = false } = {}) {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';

  const allowedTags = allowVideo
    ? [...BASE_ALLOWED_TAGS, ...VIDEO_ALLOWED_TAGS]
    : BASE_ALLOWED_TAGS;

  const allowedAttr = allowVideo
    ? [...BASE_ALLOWED_ATTR, ...VIDEO_ALLOWED_ATTR]
    : BASE_ALLOWED_ATTR;

  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttr,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: SAFE_URI_REGEXP,
    FORBID_TAGS: [
      'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math',
      'form', 'input', 'textarea', 'button', 'select', 'base', 'meta', 'link',
    ],
    FORBID_ATTR: ['style', 'srcdoc', 'formaction'],
  });
}

/**
 * Safely serializes JSON-LD data (object or raw JSON string) for embedding inside
 * `<script type="application/ld+json">`, escaping `<`, `>`, `&`, and Unicode line separators
 * to prevent `</script>` breakout XSS.
 *
 * Returns empty string if input is empty or invalid JSON.
 */
export function serializeJsonLd(input) {
  if (input === null || input === undefined) return '';

  let parsed = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return '';
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return '';
    }
  }

  try {
    return JSON.stringify(parsed)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  } catch {
    return '';
  }
}

const CSS_LENGTH_REGEX = /^\d+(?:\.\d+)?(?:rem|em|px|%|vw|vh|ch)$/i;
const CSS_HEX_COLOR_REGEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const CSS_FUNC_COLOR_REGEX = /^(?:rgb|rgba|hsl|hsla)\(\s*\d+(?:\.\d+)?%?(?:\s*,\s*|\s+)\d+(?:\.\d+)?%?(?:\s*,\s*|\s+)\d+(?:\.\d+)?%?(?:\s*(?:,|\/)\s*(?:0|1|0?\.\d+|\d+%))?\s*\)$/i;

/**
 * Validates a CSS font-size / length value before interpolating into a `<style>` block.
 */
export function sanitizeCssSize(value, fallback = '1rem') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed.length > 32) return fallback;
  return CSS_LENGTH_REGEX.test(trimmed) ? trimmed : fallback;
}

/**
 * Validates a CSS color value (hex or numeric rgb/rgba/hsl/hsla) before interpolating into `<style>`.
 */
export function sanitizeCssColor(value, fallback = '#a855f7') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (trimmed.length > 48) return fallback;
  if (CSS_HEX_COLOR_REGEX.test(trimmed) || CSS_FUNC_COLOR_REGEX.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}
