import React from 'react';
import Link from 'next/link';
import { redirect, permanentRedirect } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';
import { getSettings } from '@/actions/settings';
import { getPublishedDevicesByIds, publishedDeviceSummaries } from '@/actions/devices';
import { rawOrigin, getDeviceFirstImage, generateBrandSlug } from '@/lib/utils';

export const revalidate = 3600;
import {
  buildComparisonSlug,
  parseComparisonSlug,
  generateComparisonPairs,
  getRelatedCuratedComparisons,
  resolveComparisonDeviceIds,
} from '@/lib/devices/comparison-helpers';
import {
  getCuratedComparisonByDeviceIds,
  buildComparisonVerdict,
} from '@/lib/devices/curated-comparisons';
import EmptyState from '../_components/EmptyState';
import ComparisonHeader from '../_components/ComparisonHeader';
import ComparisonVerdict from '../_components/ComparisonVerdict';
import ComparisonBody from '../_components/ComparisonBody';
import ComparisonBreadcrumb from '../_components/ComparisonBreadcrumb';
import RightSidebar from '@/components/sidebar/RightSidebar';
import { serializeJsonLd } from '@/lib/security/sanitize';

/**
 * Dynamic SEO Metadata for Device Comparisons
 */
export async function generateMetadata({ params, searchParams }) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;
  const settings = await getSettings();

  const rawSlug = resolvedParams?.comparisonSlug ? resolvedParams.comparisonSlug.join('/') : '';
  let rawIds = parseComparisonSlug(rawSlug);

  // Fallback to legacy query parameters if no slug provided
  if (rawIds.length === 0 && resolvedSearchParams?.ids) {
    rawIds = String(resolvedSearchParams.ids).split(',').filter(Boolean);
  }

  const ids = resolveComparisonDeviceIds(rawIds);

  const rawBaseTitle = settings?.seo?.comparisons?.title || 'Compare Smartphones Side-by-Side';
  const baseTitle = rawBaseTitle.replace(/\s*\|\s*Sphinix Mobile\s*$/i, '').trim() || 'Compare Smartphones Side-by-Side';
  const baseDesc = settings?.seo?.comparisons?.description || 'Compare mobile phone specifications side by side. Contrast displays, processors, cameras, battery life, and prices.';
  const baseKeywords = settings?.seo?.comparisons?.keywords
    ? settings.seo.comparisons.keywords.split(',').map(k => k.trim()).filter(Boolean)
    : ['compare phones', 'smartphone comparison', 'mobile specs comparison'];

  if (ids.length === 0) {
    return {
      title: baseTitle,
      description: baseDesc,
      keywords: baseKeywords,
      alternates: {
        canonical: `${rawOrigin}/compare`,
      },
      openGraph: {
        title: settings?.seo?.comparisons?.ogTitle || baseTitle,
        description: settings?.seo?.comparisons?.ogDescription || baseDesc,
        images: settings?.seo?.comparisons?.ogImage ? [{ url: settings.seo.comparisons.ogImage }] : [],
      },
    };
  }

  const devices = await getPublishedDevicesByIds(ids);
  if (!devices || devices.length === 0) {
    return {
      title: baseTitle,
      description: baseDesc,
      keywords: baseKeywords,
      alternates: {
        canonical: `${rawOrigin}/compare`,
      },
    };
  }

  const canonicalSlug = buildComparisonSlug(devices.map(d => d.id));
  const comparisonNames = devices.map(d => d.name).join(' vs ');
  const curated = getCuratedComparisonByDeviceIds(devices.map(d => d.id));

  // Dynamic SEO Page Title & Description (root layout template appends " | Sphinix Mobile")
  const pageTitle = curated?.seoTitle || `${comparisonNames} — Full Specs Comparison & Differences`;
  const pageDesc =
    curated?.metaDescription ||
    `Compare ${comparisonNames} side-by-side. Detailed breakdown of display brightness, cameras, processor performance, battery life, and pricing.`;

  const deviceKeywords = devices.flatMap(d => [d.name, d.brand, `${d.name} specs`, `${d.name} price`]);
  const combinedKeywords = Array.from(new Set([...deviceKeywords, ...baseKeywords, `${comparisonNames} comparison`]));

  const ogImage = settings?.seo?.comparisons?.ogImage
    ? settings.seo.comparisons.ogImage
    : (getDeviceFirstImage(devices[0]) || '');

  const canonicalUrl = `${rawOrigin}/compare/${encodeURIComponent(canonicalSlug)}`;

  return {
    title: pageTitle,
    description: pageDesc,
    keywords: combinedKeywords,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: pageTitle,
      description: pageDesc,
      url: canonicalUrl,
      images: ogImage ? [{ url: ogImage }] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: pageDesc,
    },
  };
}

export default async function ComparePage({ params, searchParams }) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;

  const rawSlug = resolvedParams?.comparisonSlug ? resolvedParams.comparisonSlug.join('/') : '';
  let rawIds = parseComparisonSlug(rawSlug);

  // If query parameters are used on /compare?ids=a,b, redirect to clean slug
  if (rawIds.length === 0 && resolvedSearchParams?.ids) {
    const queryIds = resolveComparisonDeviceIds(String(resolvedSearchParams.ids).split(',').filter(Boolean));
    const cleanSlug = buildComparisonSlug(queryIds);
    if (cleanSlug) {
      redirect(`/compare/${cleanSlug}`);
    }
  }

  const ids = resolveComparisonDeviceIds(rawIds);

  let compareList = [];
  if (ids.length > 0) {
    compareList = await getPublishedDevicesByIds(ids);
  }

  // Canonical redirect: If the slug used aliases or non-alphabetical order, 308 redirect to canonical URL
  if (compareList.length > 1) {
    const canonicalSlug = buildComparisonSlug(compareList.map(d => d.id));
    if (rawSlug && rawSlug !== canonicalSlug) {
      permanentRedirect(`/compare/${canonicalSlug}`);
    }
  } else if (compareList.length === 1 && rawSlug && rawSlug !== compareList[0].id) {
    permanentRedirect(`/compare/${compareList[0].id}`);
  }

  if (!compareList || compareList.length === 0) {
    const popularCandidates = await publishedDeviceSummaries(80);
    const popularComparisons = generateComparisonPairs(popularCandidates || [], 30);
    return <EmptyState popularComparisons={popularComparisons} />;
  }

  const curated = getCuratedComparisonByDeviceIds(compareList.map(d => d.id));

  // Preserve curated device order (Device A left, Device B right) when matching a curated pair
  if (curated && compareList.length === 2) {
    const devA = compareList.find(d => d.id === curated.slugA);
    const devB = compareList.find(d => d.id === curated.slugB);
    if (devA && devB) {
      compareList = [devA, devB];
    }
  }

  const verdict = buildComparisonVerdict(compareList, curated);

  // Fetch cached lightweight published summaries for related curated comparison internal links
  const allPublished = await publishedDeviceSummaries(80);
  const relatedComparisons = getRelatedCuratedComparisons(compareList, allPublished || [], 6);

  // Dynamic grid column class based on number of devices
  const gridColsClass = compareList.length === 1
    ? 'grid-cols-2'
    : compareList.length === 2
      ? 'grid-cols-3'
      : 'grid-cols-4';

  const comparisonTitle = compareList.map(d => d.name).join(' vs ');
  const pageHeading = curated?.seoTitle || `${comparisonTitle} — Specs Comparison`;
  const canonicalSlug = buildComparisonSlug(compareList.map(d => d.id));

  // Structured JSON-LD schema for Google Rich Results (WebPage ItemList + BreadcrumbList)
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: pageHeading,
      description:
        curated?.metaDescription ||
        `Side-by-side comparison of ${comparisonTitle} specifications and features.`,
      url: `${rawOrigin}/compare/${encodeURIComponent(canonicalSlug)}`,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: compareList.map((device, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: device.name,
          url: `${rawOrigin}/phones/${encodeURIComponent(generateBrandSlug(device.brand || 'phone'))}/${device.id}`,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: rawOrigin,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Compare',
          item: `${rawOrigin}/compare`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: comparisonTitle,
          item: `${rawOrigin}/compare/${encodeURIComponent(canonicalSlug)}`,
        },
      ],
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <div className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 relative flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* MAIN CONTENT AREA */}
          <div className="lg:col-span-8">
            <ComparisonBreadcrumb title={comparisonTitle} />

            <header className="mb-6">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                {pageHeading}
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Side-by-side breakdown of display, chipset, camera sensors, battery capacity, software, and launch pricing.
              </p>
            </header>

            <div className="flex flex-col gap-6">
              <ComparisonHeader
                compareList={compareList}
                gridColsClass={gridColsClass}
              />

              {verdict && <ComparisonVerdict verdict={verdict} />}

              <section aria-labelledby="full-specs-heading" className="space-y-4">
                <h2 id="full-specs-heading" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Full Technical Specifications
                </h2>
                <ComparisonBody
                  compareList={compareList}
                  gridColsClass={gridColsClass}
                />
              </section>

              {/* Related Curated Comparisons for Internal Linking */}
              {relatedComparisons.length > 0 && (
                <section aria-labelledby="related-comparisons-heading" className="pt-4">
                  <div className="flex items-center justify-between mb-4">
                    <h2 id="related-comparisons-heading" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      Related Phone Comparisons
                    </h2>
                    <Link
                      href="/compare"
                      className="text-xs sm:text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      All Comparisons &rarr;
                    </Link>
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {relatedComparisons.map((item) => (
                      <li key={item.slug}>
                        <Link
                          href={`/compare/${item.slug}`}
                          className="group flex items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500/60 shadow-sm transition-all"
                        >
                          <div className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                              {item.seoTitle}
                            </span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {item.deviceA.name} vs {item.deviceB.name}
                            </span>
                          </div>
                          <ArrowLeftRight className="w-4 h-4 text-slate-400 group-hover:text-brand-500 shrink-0" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>

          {/* RIGHT SIDEBAR */}
          <RightSidebar />
        </div>
      </div>
    </>
  );
}
