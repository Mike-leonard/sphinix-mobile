import { unstable_cache, revalidateTag } from 'next/cache';

export const PUBLIC_CACHE_REVALIDATE = 3600; // 1 hour

export const CACHE_TAGS = {
  DEVICES: 'devices',
  BLOGS: 'blogs',
  BRANDS: 'device-brands',
  FILTERS: 'device-filters',
  ATTRIBUTES: 'device-attributes',
  RATING_BARS: 'rating-bars',
  CATEGORIES: 'blog-categories',
  SETTINGS: 'site-settings',
  SEARCH_INDEX: 'search-index',
};

/**
 * Wraps an async query function with Next.js `unstable_cache` (1h default TTL + tags),
 * falling back cleanly to direct execution in Vitest or non-Next runtime contexts
 * where `incrementalCache` is not initialized.
 *
 * @template T
 * @param {(...args: any[]) => Promise<T>} fn
 * @param {string[]} keyParts
 * @param {{ revalidate?: number, tags?: string[] }} [options]
 * @returns {(...args: any[]) => Promise<T>}
 */
export function createCachedQuery(fn, keyParts, options = {}) {
  const revalidate = options.revalidate ?? PUBLIC_CACHE_REVALIDATE;
  const tags = options.tags ?? [];

  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return fn;
  }

  const cachedFn = unstable_cache(fn, keyParts, { revalidate, tags });

  return async (...args) => {
    try {
      return await cachedFn(...args);
    } catch (err) {
      const msg = String(err?.message || '');
      if (
        msg.includes('incrementalCache missing') ||
        msg.includes('Invariant: incrementalCache')
      ) {
        return await fn(...args);
      }
      throw err;
    }
  };
}

/**
 * Safely invalidates one or more Next.js Data Cache tags after a write mutation.
 * Tolerates non-request contexts (scripts, unit tests) without throwing.
 *
 * @param {...string} tags
 */
export function safeRevalidateTags(...tags) {
  for (const tag of tags) {
    if (!tag) continue;
    try {
      revalidateTag(tag, 'max');
    } catch {
      try {
        revalidateTag(tag);
      } catch {
        // Ignore in non-request contexts (unit tests / standalone scripts)
      }
    }
  }
}
