import prisma from '@/lib/prisma';
import { getSettings } from '@/actions/settings';
import { generateBrandSlug, generateBlogSlug } from '@/lib/utils';
import { generateComparisonPairs } from '@/lib/devices/comparison-helpers';
import { CACHE_TAGS, createCachedQuery, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { logQueryEgress } from '@/lib/db/query-logger';

export const revalidate = 3600; // Cache sitemap for 1 hour + tag revalidation on publish/edit/delete

const getSitemapDevices = createCachedQuery(
  async () => {
    const start = Date.now();
    const rows = await prisma.device.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        id: true,
        name: true,
        brandName: true,
        updatedAt: true,
        isTopRated: true,
        isNew: true,
        rating: true,
      },
      orderBy: [
        { isTopRated: 'desc' },
        { isNew: 'desc' },
        { rating: 'desc' },
        { updatedAt: 'desc' },
      ],
    });
    logQueryEgress('sitemap:devices', rows, start);
    return rows;
  },
  ['sitemap:published-devices'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

const getSitemapBlogs = createCachedQuery(
  async () => {
    const start = Date.now();
    const rows = await prisma.blog.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
    });
    logQueryEgress('sitemap:blogs', rows, start);
    return rows;
  },
  ['sitemap:published-blogs'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

/**
 * Safely parses Date objects to avoid serialization crashes in Next.js
 */
function safeDate(input) {
  if (!input) return new Date();
  const d = new Date(input);
  return isNaN(d.getTime()) ? new Date() : d;
}

export default async function sitemap() {
  // Determine production base URL, ensuring no accidental localhost in production environments
  let baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || process.env.BASE_URL || 'https://sphinix.xyz').replace(/\/$/, '');
  if (process.env.NODE_ENV === 'production' && (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1'))) {
    baseUrl = 'https://sphinix.xyz';
  }

  // Static site routes fallback
  const staticRoutes = [
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/phones`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/blogs`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/compare`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/contact-support`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms-of-service`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  try {
    const settings = await getSettings();
    if (settings?.seo?.advanced?.generateSitemap === false) {
      return [];
    }

    // Dynamic published smartphone detail pages + brand hub pages
    let brandRoutes = [];
    let phoneRoutes = [];
    let publishedDevices = [];
    try {
      publishedDevices = await getSitemapDevices();

      const brandLatestMap = new Map();
      phoneRoutes = (publishedDevices || []).map((device) => {
        const brandSlug = generateBrandSlug(device.brandName || 'general');
        const deviceSlug = device.id;
        const deviceDate = safeDate(device.updatedAt);

        if (brandSlug && brandSlug !== 'general') {
          const prevDate = brandLatestMap.get(brandSlug);
          if (!prevDate || deviceDate > prevDate) {
            brandLatestMap.set(brandSlug, deviceDate);
          }
        }

        return {
          url: `${baseUrl}/phones/${brandSlug}/${deviceSlug}`,
          lastModified: deviceDate,
          changeFrequency: 'weekly',
          priority: 0.8,
        };
      });

      brandRoutes = Array.from(brandLatestMap.entries()).map(([brandSlug, lastModified]) => ({
        url: `${baseUrl}/phones/${brandSlug}`,
        lastModified,
        changeFrequency: 'weekly',
        priority: 0.85,
      }));
    } catch (e) {
      console.error('Error generating phone sitemap routes:', e);
    }

    // Dynamic published smartphone comparison pages (curated Tiers 1-3 first, then balanced rivals/siblings)
    let comparisonRoutes = [];
    try {
      const comparisonPairs = generateComparisonPairs(publishedDevices || [], 60);
      comparisonRoutes = (comparisonPairs || []).map((pair) => ({
        url: `${baseUrl}/compare/${pair.slug}`,
        lastModified: safeDate(pair.updatedAt),
        changeFrequency: 'weekly',
        priority: pair.tier === 1 ? 0.9 : 0.85,
      }));
    } catch (e) {
      console.error('Error generating comparison sitemap routes:', e);
    }

    // Dynamic published blog articles (deduplicated by slug)
    let blogRoutes = [];
    try {
      const publishedBlogs = await getSitemapBlogs();

      const seenBlogSlugs = new Set();
      for (const blog of publishedBlogs || []) {
        const blogSlug = generateBlogSlug(blog.title) || String(blog.id);
        if (!seenBlogSlugs.has(blogSlug)) {
          seenBlogSlugs.add(blogSlug); 
          blogRoutes.push({
            url: `${baseUrl}/blogs/${blogSlug}`,
            lastModified: safeDate(blog.updatedAt),
            changeFrequency: 'weekly',
            priority: 0.7,
          });
        }
      }
    } catch (e) {
      console.error('Error generating blog sitemap routes:', e);
    }

    return [...staticRoutes, ...brandRoutes, ...phoneRoutes, ...comparisonRoutes, ...blogRoutes];
  } catch (globalError) {
    console.error('Global error in sitemap generation:', globalError);
    // Return static routes so sitemap.xml NEVER throws 500 Internal Server Error
    return staticRoutes;
  }
}
