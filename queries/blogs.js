import prisma from '@/lib/prisma';
import { generateBlogSlug } from '@/lib/utils';
import { CACHE_TAGS, createCachedQuery, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { logQueryEgress } from '@/lib/db/query-logger';

/**
 * Lightweight column projection for blog lists, cards, sidebars, and admin tables.
 * Excludes full article HTML `content` and `seo` JSON from list queries.
 */
const BLOG_LIST_SELECT = {
  id: true,
  title: true,
  excerpt: true,
  date: true,
  readTime: true,
  author: true,
  category: true,
  categoryId: true,
  color: true,
  image: true,
  status: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Normalizes DB blog record by lowercasing status field and attaching clean slug.
 */
export function formatBlog(blog) {
  if (!blog) return null;
  const s = (blog.status || 'DRAFT').toLowerCase();
  return {
    ...blog,
    slug: blog.slug || generateBlogSlug(blog.title) || String(blog.id),
    status: s === 'trashed' ? 'trash' : s,
  };
}

/**
 * Cached lightweight slug index for published blogs ({ id, title }) so slug resolution
 * never transfers full article content HTML for all rows.
 */
const getCachedPublishedBlogSlugIndex = createCachedQuery(
  async () => {
    const start = Date.now();
    const rows = await prisma.blog.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, title: true },
      orderBy: { createdAt: 'desc' },
    });
    logQueryEgress('blogs:publishedSlugIndex', rows, start);
    return rows;
  },
  ['blogs:published-slug-index'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

/**
 * Admin query: fetches all blog list rows (excluding heavy `content` HTML).
 */
export async function getAllBlogs() {
  const start = Date.now();
  const blogs = await prisma.blog.findMany({
    select: BLOG_LIST_SELECT,
    orderBy: { createdAt: 'desc' },
  });
  const formatted = blogs.map(formatBlog);
  logQueryEgress('blogs:adminList', formatted, start);
  return formatted;
}

/**
 * Public cached query: counts published blogs matching search or category filters.
 */
const getCachedPublishedBlogsCount = createCachedQuery(
  async (serializedKey) => {
    const start = Date.now();
    const { query, category } = JSON.parse(serializedKey);
    const where = { status: 'PUBLISHED' };

    if (category && category !== 'All') {
      where.category = { equals: category, mode: 'insensitive' };
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: 'insensitive' } },
        { excerpt: { contains: query, mode: 'insensitive' } }
      ];
    }

    const count = await prisma.blog.count({ where });
    logQueryEgress(`blogs:count(cat=${category})`, { count }, start);
    return count;
  },
  ['blogs:published-count'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

export async function getPublishedBlogsCount(optionsOrQuery = '', categoryParam = 'All') {
  let query = '';
  let category = 'All';

  if (typeof optionsOrQuery === 'object' && optionsOrQuery !== null) {
    query = String(optionsOrQuery.query || '').trim();
    category = String(optionsOrQuery.category || 'All').trim();
  } else {
    query = String(optionsOrQuery || '').trim();
    category = String(categoryParam || 'All').trim();
  }

  return await getCachedPublishedBlogsCount(JSON.stringify({ query, category }));
}

/**
 * Public cached query: fetches paginated lightweight published blog list rows.
 */
const getCachedPublishedBlogs = createCachedQuery(
  async (serializedKey) => {
    const start = Date.now();
    const { limit, query, category, offset } = JSON.parse(serializedKey);
    const where = { status: 'PUBLISHED' };

    if (category && category !== 'All') {
      where.category = { equals: category, mode: 'insensitive' };
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: 'insensitive' } },
        { excerpt: { contains: query, mode: 'insensitive' } }
      ];
    }

    const blogs = await prisma.blog.findMany({
      where,
      select: BLOG_LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });

    const formatted = blogs.map(formatBlog);
    logQueryEgress(`blogs:catalog(limit=${limit},offset=${offset})`, formatted, start);
    return formatted;
  },
  ['blogs:published-catalog'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

export async function getPublishedBlogs(optionsOrLimit = 10, queryParam = '', categoryParam = 'All', offsetParam = 0) {
  let limit = 10;
  let query = '';
  let category = 'All';
  let offset = 0;

  if (typeof optionsOrLimit === 'object' && optionsOrLimit !== null) {
    limit = Math.min(Math.max(1, Number(optionsOrLimit.limit ?? 10)), 100);
    query = String(optionsOrLimit.query || '').trim();
    category = String(optionsOrLimit.category || 'All').trim();
    offset = Math.max(0, Number(optionsOrLimit.offset ?? 0));
  } else {
    limit = Math.min(Math.max(1, Number(optionsOrLimit ?? 10)), 100);
    query = String(queryParam || '').trim();
    category = String(categoryParam || 'All').trim();
    offset = Math.max(0, Number(offsetParam ?? 0));
  }

  return await getCachedPublishedBlogs(JSON.stringify({ limit, query, category, offset }));
}

/**
 * Public cached query: aggregates published blog counts grouped by category.
 */
const getCachedBlogCategoryCounts = createCachedQuery(
  async () => {
    const start = Date.now();
    const counts = await prisma.blog.groupBy({
      by: ['category'],
      where: { status: 'PUBLISHED' },
      _count: { id: true },
    });
    logQueryEgress('blogs:categoryCounts', counts, start);
    return counts;
  },
  ['blogs:category-counts'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS, CACHE_TAGS.CATEGORIES] }
);

export async function getBlogCategoryCountsQuery() {
  return await getCachedBlogCategoryCounts();
}

export async function getFeaturedBlogs() {
  const blogs = await prisma.blog.findMany({
    where: { status: 'PUBLISHED' },
    select: BLOG_LIST_SELECT,
    orderBy: { createdAt: 'desc' },
    take: 3,
  });
  return blogs.map(formatBlog);
}

export async function getRecentBlogs(limit = 10) {
  return await getPublishedBlogs({ limit });
}

export async function getBlogsBySearch(query) {
  const blogs = await prisma.blog.findMany({
    where: {
      status: 'PUBLISHED',
      OR: [
        { title: { contains: query, mode: 'insensitive' } },
        { excerpt: { contains: query, mode: 'insensitive' } },
        { category: { contains: query, mode: 'insensitive' } }
      ]
    },
    select: BLOG_LIST_SELECT,
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  return blogs.map(formatBlog);
}

export async function getTrendingBlogs(limit = 10) {
  return await getPublishedBlogs({ limit });
}

export async function getBlogsBySearchWithPagination(query, page = 1, limit = 10) {
  const skip = (page - 1) * limit;
  const where = {
    status: 'PUBLISHED',
    OR: [
      { title: { contains: query, mode: 'insensitive' } },
      { excerpt: { contains: query, mode: 'insensitive' } },
      { category: { contains: query, mode: 'insensitive' } }
    ]
  };

  const [blogs, total] = await Promise.all([
    prisma.blog.findMany({
      where,
      select: BLOG_LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.blog.count({ where }),
  ]);

  return { blogs: blogs.map(formatBlog), total };
}

export async function getBlogsByCategory(category, limit = 10) {
  return await getPublishedBlogs({ limit, category });
}

/**
 * Admin detail query: fetches full blog record including HTML `content` and `seo`.
 */
export async function getBlogById(id) {
  const parsedId = parseInt(id, 10);
  if (Number.isNaN(parsedId)) return null;
  const blog = await prisma.blog.findUnique({
    where: { id: parsedId },
  });
  return formatBlog(blog);
}

/**
 * Public cached detail query by numeric ID.
 */
const getCachedPublishedBlogById = createCachedQuery(
  async (parsedId) => {
    const start = Date.now();
    const blog = await prisma.blog.findFirst({
      where: { id: parsedId, status: 'PUBLISHED' },
    });
    const formatted = formatBlog(blog);
    logQueryEgress(`blogs:detailById(${parsedId})`, formatted, start);
    return formatted;
  },
  ['blogs:published-detail-id'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

export async function getPublishedBlogByIdQuery(id) {
  const parsedId = parseInt(id, 10);
  if (Number.isNaN(parsedId)) return null;
  return await getCachedPublishedBlogById(parsedId);
}

/**
 * Admin lookup by slug: selects lightweight `{ id, title }` first, then loads full row for match.
 */
export async function getBlogBySlugQuery(slug) {
  if (!slug) return null;
  const numericId = /^\d+$/.test(String(slug)) ? parseInt(slug, 10) : null;
  if (numericId !== null) {
    return await getBlogById(numericId);
  }

  const index = await prisma.blog.findMany({
    select: { id: true, title: true },
  });
  const matched = index.find((b) => generateBlogSlug(b.title) === slug);
  if (!matched) return null;
  return await getBlogById(matched.id);
}

/**
 * Public cached detail lookup by slug: resolves ID via cached `{ id, title }` index,
 * then fetches only that 1 article's full row.
 */
const getCachedPublishedBlogBySlug = createCachedQuery(
  async (cleanSlug) => {
    const start = Date.now();
    let targetId = /^\d+$/.test(cleanSlug) ? parseInt(cleanSlug, 10) : null;

    if (targetId === null) {
      const slugIndex = await getCachedPublishedBlogSlugIndex();
      const matched = slugIndex.find(
        (b) => generateBlogSlug(b.title) === cleanSlug || String(b.id) === cleanSlug
      );
      if (!matched) return null;
      targetId = matched.id;
    }

    const blog = await prisma.blog.findFirst({
      where: { id: targetId, status: 'PUBLISHED' },
    });
    const formatted = formatBlog(blog);
    logQueryEgress(`blogs:detail(${cleanSlug})`, formatted, start);
    return formatted;
  },
  ['blogs:published-detail-slug'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

export async function getPublishedBlogBySlugQuery(slug) {
  if (!slug) return null;
  return await getCachedPublishedBlogBySlug(String(slug).trim());
}

export async function getPublishedBlogsByIdsQuery(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const parsedIds = ids.map((id) => parseInt(id, 10)).filter((id) => !Number.isNaN(id));
  if (parsedIds.length === 0) return [];
  const blogs = await prisma.blog.findMany({
    where: {
      id: { in: parsedIds },
      status: 'PUBLISHED',
    },
    select: BLOG_LIST_SELECT,
  });
  return blogs.map(formatBlog);
}

/**
 * Public cached related blogs query (lightweight list columns only).
 */
const getCachedRelatedBlogs = createCachedQuery(
  async (blogId, category, limit) => {
    const start = Date.now();
    let related = await prisma.blog.findMany({
      where: {
        status: 'PUBLISHED',
        category,
        NOT: { id: blogId },
      },
      select: BLOG_LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    if (related.length < limit) {
      const remainingLimit = limit - related.length;
      const relatedIds = related.map((b) => b.id);
      const others = await prisma.blog.findMany({
        where: {
          status: 'PUBLISHED',
          NOT: { id: { in: [blogId, ...relatedIds] } },
        },
        select: BLOG_LIST_SELECT,
        orderBy: { createdAt: 'desc' },
        take: remainingLimit,
      });
      related = [...related, ...others];
    }

    const formatted = related.map(formatBlog);
    logQueryEgress(`blogs:related(${blogId})`, formatted, start);
    return formatted;
  },
  ['blogs:related'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.BLOGS] }
);

export async function getRelatedBlogsQuery(currentBlog, limit = 3) {
  if (!currentBlog) return [];
  return await getCachedRelatedBlogs(currentBlog.id, currentBlog.category || 'General', limit);
}

/**
 * MUTATION QUERIES
 */
export async function createBlogQuery(data) {
  const payload = { ...data };
  if (payload.status) {
    const s = payload.status.toUpperCase();
    payload.status = (s === 'TRASH' || s === 'TRASHED') ? 'TRASHED' : s;
  }
  const created = await prisma.blog.create({
    data: payload,
  });
  return formatBlog(created);
}

export async function updateBlogById(id, data) {
  const payload = { ...data };
  if (payload.status) {
    const s = payload.status.toUpperCase();
    payload.status = (s === 'TRASH' || s === 'TRASHED') ? 'TRASHED' : s;
  }
  const updated = await prisma.blog.update({
    where: { id: parseInt(id, 10) },
    data: payload,
  });
  return formatBlog(updated);
}

export async function deleteBlogById(id) {
  return await prisma.blog.delete({
    where: { id: parseInt(id, 10) },
  });
}

export async function updateBlogCategory(oldCategory, newCategory) {
  return await prisma.blog.updateMany({
    where: {
      category: {
        equals: oldCategory,
        mode: 'insensitive',
      },
    },
    data: { category: newCategory },
  });
}
