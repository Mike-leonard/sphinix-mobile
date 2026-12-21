/**
 * Utility functions for building and parsing clean SEO comparison slugs.
 * Delimiter: '-vs-'
 * Example: ['apple-iphone-17-pro', 'samsung-galaxy-s26-ultra'] <-> 'apple-iphone-17-pro-vs-samsung-galaxy-s26-ultra'
 */
import {
  CURATED_COMPARISONS,
  resolveComparisonDeviceIds,
} from '@/lib/devices/curated-comparisons';

/**
 * Builds a canonical comparison slug from an array of device IDs/slugs.
 * Always sorts IDs alphabetically so that 'A vs B' and 'B vs A' resolve to the exact same canonical URL.
 * 
 * @param {string[]} deviceIds - Array of device IDs (e.g. ['galaxy-s26', 'iphone-17-pro'])
 * @returns {string} Clean URL slug (e.g. 'apple-iphone-17-pro-vs-samsung-galaxy-s26-ultra')
 */
export function buildComparisonSlug(deviceIds) {
  if (!Array.isArray(deviceIds) || deviceIds.length === 0) return '';
  const cleanIds = deviceIds
    .map(id => String(id).trim().toLowerCase())
    .filter(Boolean);

  if (cleanIds.length === 0) return '';
  return [...cleanIds].sort().join('-vs-');
}

/**
 * Parses a combined comparison slug back into individual device IDs.
 * 
 * @param {string|string[]} slugParam - The slug string or catch-all array from Next.js params
 * @returns {string[]} Array of individual device IDs
 */
export function parseComparisonSlug(slugParam) {
  if (!slugParam) return [];
  const rawString = Array.isArray(slugParam) ? slugParam.join('/') : String(slugParam);
  if (!rawString.trim()) return [];

  return rawString
    .split('-vs-')
    .map(part => part.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Checks if the given raw slug matches its canonical sorted form.
 * 
 * @param {string|string[]} slugParam
 * @returns {boolean} True if already in canonical alphabetical order
 */
export function isCanonicalComparisonSlug(slugParam) {
  const ids = parseComparisonSlug(slugParam);
  if (ids.length <= 1) return true;
  const canonical = buildComparisonSlug(ids);
  const current = Array.isArray(slugParam) ? slugParam.join('/') : String(slugParam);
  return current === canonical;
}

/**
 * Generates high-value, deduplicated comparison pairs from a list of devices.
 * Prioritizes:
 * 1. Curated high-priority SEO matchups (Tiers 1–3) when both devices are published
 * 2. Balanced cross-brand rival pairs & intra-brand sibling pairs (preventing one brand from exhausting all slots)
 * 
 * @param {Array<Object>} devices - Array of published device objects
 * @param {number} [maxPairs=60] - Maximum pairs to return
 * @returns {Array<{ slug: string, deviceA: Object, deviceB: Object, updatedAt: Date, isCurated?: boolean, tier?: number, priority?: number, seoTitle?: string }>}
 */
export function generateComparisonPairs(devices, maxPairs = 60) {
  if (!Array.isArray(devices) || devices.length < 2) return [];

  const pairs = [];
  const seenSlugs = new Set();
  const deviceById = new Map(devices.map(d => [String(d.id).toLowerCase(), d]));

  const addPair = (dev1, dev2, meta = {}) => {
    if (!dev1 || !dev2 || dev1.id === dev2.id) return false;
    const slug = buildComparisonSlug([dev1.id, dev2.id]);
    if (!slug || seenSlugs.has(slug)) return false;

    seenSlugs.add(slug);
    const date1 = dev1.updatedAt ? new Date(dev1.updatedAt) : new Date();
    const date2 = dev2.updatedAt ? new Date(dev2.updatedAt) : new Date();
    const latestDate = date1 > date2 ? date1 : date2;

    pairs.push({
      slug,
      deviceA: dev1,
      deviceB: dev2,
      updatedAt: latestDate,
      ...meta,
    });
    return true;
  };

  // 1. Seed curated priority matchups first (in priority order 1..30)
  for (const curated of CURATED_COMPARISONS) {
    if (pairs.length >= maxPairs) return pairs;
    const devA = deviceById.get(curated.slugA);
    const devB = deviceById.get(curated.slugB);
    if (devA && devB) {
      addPair(devA, devB, {
        isCurated: true,
        tier: curated.tier,
        priority: curated.priority,
        seoTitle: curated.seoTitle,
      });
    }
  }

  if (pairs.length >= maxPairs) return pairs;

  // Group devices by brand
  const byBrand = {};
  for (const device of devices) {
    const brand = (device.brandName || device.brand || 'Other').toLowerCase();
    if (!byBrand[brand]) byBrand[brand] = [];
    byBrand[brand].push(device);
  }

  const brands = Object.keys(byBrand);

  // Build candidate pools for cross-brand rivalries and intra-brand siblings,
  // then interleave them so neither category starves the other.
  const crossBrandCandidates = [];
  for (let b1 = 0; b1 < brands.length; b1++) {
    for (let b2 = b1 + 1; b2 < brands.length; b2++) {
      const listA = byBrand[brands[b1]];
      const listB = byBrand[brands[b2]];

      for (let i = 0; i < Math.min(listA.length, 2); i++) {
        for (let j = 0; j < Math.min(listB.length, 2); j++) {
          crossBrandCandidates.push([listA[i], listB[j]]);
        }
      }
    }
  }

  const siblingCandidates = [];
  for (const brand of brands) {
    const list = byBrand[brand];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < Math.min(list.length, i + 3); j++) {
        siblingCandidates.push([list[i], list[j]]);
      }
    }
  }

  // 2. Interleave cross-brand rivals and intra-brand siblings evenly
  let cIdx = 0;
  let sIdx = 0;
  while (pairs.length < maxPairs && (cIdx < crossBrandCandidates.length || sIdx < siblingCandidates.length)) {
    if (cIdx < crossBrandCandidates.length) {
      const [d1, d2] = crossBrandCandidates[cIdx++];
      addPair(d1, d2);
      if (pairs.length >= maxPairs) break;
    }
    if (sIdx < siblingCandidates.length) {
      const [d1, d2] = siblingCandidates[sIdx++];
      addPair(d1, d2);
    }
  }

  return pairs;
}

/**
 * Returns top competitor comparison options for a given smartphone.
 * Prioritizes curated SEO comparisons involving `currentDevice`, then fills
 * remaining slots with sibling and cross-brand rivals.
 * 
 * @param {Object} currentDevice
 * @param {Array<Object>} candidateDevices
 * @param {number} [limit=3]
 * @returns {Array<{ competitor: Object, slug: string, url: string, seoTitle?: string, isCurated?: boolean }>}
 */
export function getSuggestedComparisonsForDevice(currentDevice, candidateDevices, limit = 3) {
  if (!currentDevice || !Array.isArray(candidateDevices)) return [];

  const candidateById = new Map(candidateDevices.map(d => [String(d.id).toLowerCase(), d]));
  const currentId = String(currentDevice.id).toLowerCase();
  const seenCompetitors = new Set([currentId]);
  const results = [];

  // 1. Prioritize curated matchups involving currentDevice
  for (const curated of CURATED_COMPARISONS) {
    if (results.length >= limit) break;
    let opponentId = null;
    if (curated.slugA === currentId) opponentId = curated.slugB;
    else if (curated.slugB === currentId) opponentId = curated.slugA;

    if (opponentId && !seenCompetitors.has(opponentId)) {
      const competitor = candidateById.get(opponentId);
      if (competitor) {
        seenCompetitors.add(opponentId);
        const slug = buildComparisonSlug([currentDevice.id, competitor.id]);
        results.push({
          competitor,
          slug,
          url: `/compare/${slug}`,
          seoTitle: curated.seoTitle,
          tier: curated.tier,
          isCurated: true,
        });
      }
    }
  }

  if (results.length >= limit) return results;

  // 2. Fallback: fill remaining slots with 1 sibling + cross-brand rivals
  const currentBrand = (currentDevice.brandName || currentDevice.brand || '').toLowerCase();
  const rivals = [];
  const siblings = [];

  for (const candidate of candidateDevices) {
    if (!candidate) continue;
    const candId = String(candidate.id).toLowerCase();
    if (seenCompetitors.has(candId)) continue;
    const candBrand = (candidate.brandName || candidate.brand || '').toLowerCase();

    if (candBrand && candBrand === currentBrand) {
      siblings.push(candidate);
    } else {
      rivals.push(candidate);
    }
  }

  const hasSiblingAlready = results.some(
    r => (r.competitor.brandName || r.competitor.brand || '').toLowerCase() === currentBrand
  );

  if (!hasSiblingAlready && siblings.length > 0 && results.length < limit) {
    const comp = siblings.shift();
    seenCompetitors.add(String(comp.id).toLowerCase());
    const slug = buildComparisonSlug([currentDevice.id, comp.id]);
    results.push({ competitor: comp, slug, url: `/compare/${slug}` });
  }

  for (const rival of rivals) {
    if (results.length >= limit) break;
    seenCompetitors.add(String(rival.id).toLowerCase());
    const slug = buildComparisonSlug([currentDevice.id, rival.id]);
    results.push({ competitor: rival, slug, url: `/compare/${slug}` });
  }

  for (const sibling of siblings) {
    if (results.length >= limit) break;
    seenCompetitors.add(String(sibling.id).toLowerCase());
    const slug = buildComparisonSlug([currentDevice.id, sibling.id]);
    results.push({ competitor: sibling, slug, url: `/compare/${slug}` });
  }

  return results;
}

/**
 * Returns related curated comparisons sharing at least one device with `compareList`
 * (excluding the currently viewed comparison), for internal linking on comparison pages.
 *
 * @param {Array<Object>} compareList
 * @param {Array<Object>} publishedDevicesList
 * @param {number} [limit=6]
 * @returns {Array<{ slug: string, deviceA: Object, deviceB: Object, seoTitle: string, tier: number }>}
 */
export function getRelatedCuratedComparisons(compareList, publishedDevicesList, limit = 6) {
  if (!Array.isArray(compareList) || compareList.length === 0 || !Array.isArray(publishedDevicesList)) {
    return [];
  }

  const currentSlug = buildComparisonSlug(compareList.map(d => d.id));
  const activeIds = new Set(compareList.map(d => String(d.id).toLowerCase()));
  const deviceById = new Map(publishedDevicesList.map(d => [String(d.id).toLowerCase(), d]));
  const related = [];
  const fallback = [];

  for (const curated of CURATED_COMPARISONS) {
    if (curated.canonicalSlug === currentSlug) continue;
    const devA = deviceById.get(curated.slugA);
    const devB = deviceById.get(curated.slugB);
    if (!devA || !devB) continue;

    const item = {
      slug: curated.canonicalSlug,
      deviceA: devA,
      deviceB: devB,
      seoTitle: curated.seoTitle,
      tier: curated.tier,
      priority: curated.priority,
    };

    if (activeIds.has(curated.slugA) || activeIds.has(curated.slugB)) {
      related.push(item);
    } else {
      fallback.push(item);
    }
  }

  return [...related, ...fallback].slice(0, limit);
}

export { resolveComparisonDeviceIds };

