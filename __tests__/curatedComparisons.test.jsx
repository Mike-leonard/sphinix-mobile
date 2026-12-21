import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  CURATED_COMPARISONS,
  resolveComparisonDeviceIds,
  getCuratedComparisonBySlug,
  getCuratedComparisonByDeviceIds,
  buildComparisonVerdict,
} from '@/lib/devices/curated-comparisons';
import {
  buildComparisonSlug,
  parseComparisonSlug,
  generateComparisonPairs,
  getSuggestedComparisonsForDevice,
  getRelatedCuratedComparisons,
} from '@/lib/devices/comparison-helpers';
import ComparisonVerdict from '@/app/(main)/compare/_components/ComparisonVerdict';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }) => <a href={href} {...props}>{children}</a>,
}));

describe('Curated 30 Comparison Pages Catalog & Helpers', () => {
  it('defines all 30 unique prioritized comparison entries without duplicated site suffix in seoTitle', () => {
    expect(CURATED_COMPARISONS).toHaveLength(30);

    const seenPriorities = new Set();
    const seenCanonicalSlugs = new Set();

    for (const entry of CURATED_COMPARISONS) {
      expect(seenPriorities.has(entry.priority)).toBe(false);
      seenPriorities.add(entry.priority);

      expect(seenCanonicalSlugs.has(entry.canonicalSlug)).toBe(false);
      seenCanonicalSlugs.add(entry.canonicalSlug);

      expect(entry.canonicalSlug).toBe(buildComparisonSlug([entry.slugA, entry.slugB]));
      expect(entry.seoTitle).toBeTruthy();
      expect(entry.seoTitle).not.toMatch(/\|\s*Sphinix Mobile/i);
      expect(entry.metaDescription.length).toBeGreaterThan(50);
      expect(entry.verdictSummary.length).toBeGreaterThan(50);
      expect(entry.chooseA.length).toBeGreaterThan(0);
      expect(entry.chooseB.length).toBeGreaterThan(0);
    }
  });

  it('resolves every CSV compare_url_slug alias to the matching canonical DB comparison slug', () => {
    for (const entry of CURATED_COMPARISONS) {
      const parsedIds = parseComparisonSlug(entry.csvSlug);
      const resolvedIds = resolveComparisonDeviceIds(parsedIds);
      expect(resolvedIds).toHaveLength(2);
      expect(buildComparisonSlug(resolvedIds)).toBe(entry.canonicalSlug);

      const lookupByCanonical = getCuratedComparisonBySlug(entry.canonicalSlug);
      expect(lookupByCanonical?.priority).toBe(entry.priority);

      const lookupByCsv = getCuratedComparisonBySlug(entry.csvSlug);
      expect(lookupByCsv?.priority).toBe(entry.priority);

      const lookupByDeviceIds = getCuratedComparisonByDeviceIds(parsedIds);
      expect(lookupByDeviceIds?.priority).toBe(entry.priority);
    }
  });

  it('places curated pairs ahead of generated pairs and balances cross-brand rivals with intra-brand siblings', () => {
    // 10 Samsung devices (would previously exhaust all intra-brand slots) + 2 Apple + 2 Google
    const devices = [
      { id: 'samsung-galaxy-s26-ultra', brandName: 'Samsung', name: 'Samsung Galaxy S26 Ultra' },
      { id: 'samsung-galaxy-s25-ultra', brandName: 'Samsung', name: 'Samsung Galaxy S25 Ultra' },
      { id: 'samsung-galaxy-a56', brandName: 'Samsung', name: 'Samsung Galaxy A56' },
      { id: 'samsung-galaxy-a36', brandName: 'Samsung', name: 'Samsung Galaxy A36' },
      { id: 'samsung-galaxy-s26-1', brandName: 'Samsung', name: 'Samsung Galaxy S26' },
      { id: 'samsung-galaxy-s26-plus', brandName: 'Samsung', name: 'Samsung Galaxy S26 Plus' },
      { id: 'iphone-18-pro-max', brandName: 'Apple', name: 'iPhone 18 Pro Max' },
      { id: 'iphone-17-pro-max', brandName: 'Apple', name: 'iPhone 17 Pro Max' },
      { id: 'google-pixel-11-pro-xl', brandName: 'Google', name: 'Google Pixel 11 Pro XL' },
      { id: 'google-pixel-10-pro-xl', brandName: 'Google', name: 'Google Pixel 10 Pro XL' },
    ];

    const pairs = generateComparisonPairs(devices, 15);
    const slugs = pairs.map((p) => p.slug);

    // Priority #1, #2, #3 must appear first in exact priority order
    expect(slugs[0]).toBe('iphone-18-pro-max-vs-samsung-galaxy-s26-ultra');
    expect(slugs[1]).toBe('google-pixel-11-pro-xl-vs-iphone-18-pro-max');
    expect(slugs[2]).toBe('google-pixel-11-pro-xl-vs-samsung-galaxy-s26-ultra');
    expect(pairs[0].isCurated).toBe(true);
    expect(pairs[0].tier).toBe(1);
    expect(pairs[0].seoTitle).toBe('Galaxy S26 Ultra vs iPhone 18 Pro Max: Which Flagship Wins?');
  });

  it('prioritizes curated comparisons on device detail pages via getSuggestedComparisonsForDevice', () => {
    const s26 = { id: 'samsung-galaxy-s26-ultra', brand: 'Samsung', name: 'Samsung Galaxy S26 Ultra' };
    const candidates = [
      { id: 'samsung-galaxy-a36', brand: 'Samsung', name: 'Samsung Galaxy A36' },
      { id: 'iphone-18-pro-max', brand: 'Apple', name: 'iPhone 18 Pro Max' },
      { id: 'google-pixel-11-pro-xl', brand: 'Google', name: 'Google Pixel 11 Pro XL' },
      { id: 'oppo-find-x9-ultra', brand: 'Oppo', name: 'OPPO Find X9 Ultra' },
    ];

    const suggestions = getSuggestedComparisonsForDevice(s26, candidates, 3);
    expect(suggestions.map((s) => s.competitor.id)).toEqual([
      'iphone-18-pro-max',
      'google-pixel-11-pro-xl',
      'oppo-find-x9-ultra',
    ]);
    expect(suggestions[0].isCurated).toBe(true);
  });

  it('returns related curated comparisons excluding the currently active comparison', () => {
    const devices = [
      { id: 'samsung-galaxy-s26-ultra', name: 'Samsung Galaxy S26 Ultra' },
      { id: 'iphone-18-pro-max', name: 'iPhone 18 Pro Max' },
      { id: 'google-pixel-11-pro-xl', name: 'Google Pixel 11 Pro XL' },
      { id: 'oppo-find-x9-ultra', name: 'OPPO Find X9 Ultra' },
    ];
    const currentCompare = [devices[0], devices[1]];
    const related = getRelatedCuratedComparisons(currentCompare, devices, 4);

    expect(related.every((r) => r.slug !== 'iphone-18-pro-max-vs-samsung-galaxy-s26-ultra')).toBe(true);
    expect(related.map((r) => r.slug)).toContain('google-pixel-11-pro-xl-vs-iphone-18-pro-max');
    expect(related.map((r) => r.slug)).toContain('google-pixel-11-pro-xl-vs-samsung-galaxy-s26-ultra');
  });

  it('builds and renders ComparisonVerdict with spec highlights and device links', () => {
    const devA = {
      id: 'samsung-galaxy-s26-ultra',
      name: 'Samsung Galaxy S26 Ultra',
      brand: 'Samsung',
      price: '$1,299',
      batteryMah: 5000,
      cameraMainMp: 200,
      displaySize: 6.9,
      ramMaxGb: 16,
      chipset: 'Snapdragon 8 Elite Gen 5',
    };
    const devB = {
      id: 'iphone-18-pro-max',
      name: 'iPhone 18 Pro Max',
      brand: 'Apple',
      price: '$1,299',
      batteryMah: 5391,
      cameraMainMp: 48,
      displaySize: 6.9,
      ramMaxGb: 12,
      chipset: 'Apple A20 Pro (2nm)',
    };

    const curated = getCuratedComparisonByDeviceIds([devA.id, devB.id]);
    const verdict = buildComparisonVerdict([devA, devB], curated);

    expect(verdict.isCurated).toBe(true);
    expect(verdict.highlights.find((h) => h.label === 'Battery')?.winner).toBe('b');
    expect(verdict.highlights.find((h) => h.label === 'Main Camera')?.winner).toBe('a');
    expect(verdict.highlights.find((h) => h.label === 'Max RAM')?.winner).toBe('a');

    render(<ComparisonVerdict verdict={verdict} />);

    expect(screen.getByText('Quick Verdict & Key Differences')).toBeInTheDocument();
    expect(screen.getByText('Flagship Battle')).toBeInTheDocument();
    expect(screen.getByText('Choose Samsung Galaxy S26 Ultra if...')).toBeInTheDocument();
    expect(screen.getByText('Choose iPhone 18 Pro Max if...')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Full Samsung Galaxy S26 Ultra specs/i }))
      .toHaveAttribute('href', '/phones/samsung/samsung-galaxy-s26-ultra');
    expect(screen.getByRole('link', { name: /Full iPhone 18 Pro Max specs/i }))
      .toHaveAttribute('href', '/phones/apple/iphone-18-pro-max');
  });
});
