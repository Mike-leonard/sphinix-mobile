import prisma from '@/lib/prisma';
import { generateBlogSlug } from '@/lib/utils';
import { CACHE_TAGS, createCachedQuery, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { logQueryEgress } from '@/lib/db/query-logger';

/**
 * Cached lightweight search index snapshot (devices + blogs) regenerated on publish/edit/delete.
 * Contains ONLY minimal autocomplete fields (~5-8 KB total for the entire site) and can be
 * served via CDN (`/api/search-index`) with zero per-keystroke PostgreSQL queries.
 */
export const getPublicSearchIndexQuery = createCachedQuery(
  async () => {
    const start = Date.now();
    const [devices, blogs] = await Promise.all([
      prisma.device.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, name: true, brandName: true },
        orderBy: [{ isTopRated: 'desc' }, { isNew: 'desc' }, { name: 'asc' }],
      }),
      prisma.blog.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, title: true, category: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const snapshot = {
      generatedAt: new Date().toISOString(),
      devices: (devices || []).map((d) => ({
        id: d.id,
        slug: d.id,
        name: d.name,
        brand: d.brandName || '',
      })),
      blogs: (blogs || []).map((b) => ({
        id: b.id,
        slug: generateBlogSlug(b.title) || String(b.id),
        title: b.title,
        category: b.category || 'General',
      })),
    };

    logQueryEgress('search:publicIndexSnapshot', snapshot, start);
    return snapshot;
  },
  ['search:public-index-snapshot'],
  {
    revalidate: PUBLIC_CACHE_REVALIDATE,
    tags: [CACHE_TAGS.DEVICES, CACHE_TAGS.BLOGS, CACHE_TAGS.SEARCH_INDEX],
  }
);
