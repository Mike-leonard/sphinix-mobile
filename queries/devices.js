import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { normalizeDeviceFilterValues } from '@/lib/devices/normalizeDeviceFilterValues';
import { buildPublishedDeviceWhere } from '@/lib/devices/buildPublishedDeviceWhere';
import { prepareDeviceSpecsForSave } from '@/lib/devices/spec-normalizer';
import { generateDeviceSlug } from '@/lib/utils';
import { CACHE_TAGS, createCachedQuery, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { logQueryEgress } from '@/lib/db/query-logger';

/**
 * Formats a full DB device record, normalizing specs, pricing, and status.
 */
export function formatDevice(device) {
  if (!device) return null;
  const specsObj = (device.specs && typeof device.specs === 'object') ? device.specs : {};
  const brandVal = device.brandName || device.brand || (device.deviceBrand?.name ?? '');
  let rawStatus = (device.status || 'DRAFT').toLowerCase();
  if (rawStatus === 'trashed') rawStatus = 'trash';
  return {
    ...device,
    brand: brandVal,
    brandName: brandVal,
    price: device.price !== undefined && device.price !== null ? String(device.price) : '',
    isFlagship: Boolean(device.isFlagship),
    status: rawStatus,
    description: device.description ?? specsObj.description ?? '',
    expertRatings: device.expertRatings ?? specsObj.expertRatings ?? {},
    images: device.images ?? specsObj.images ?? ['', '', '', ''],
    imageAlts: device.imageAlts ?? specsObj.imageAlts ?? ['', '', '', ''],
    quickSpecs: specsObj.quickSpecs ?? {},
    affiliates: device.affiliates ?? specsObj.affiliates ?? {
      amazon: { url: '', price: '' },
      bestbuy: { url: '', price: '' },
      walmart: { url: '', price: '' },
      ebay: { url: '', price: '' }
    },
    allowReviews: device.allowReviews ?? specsObj.allowReviews ?? true,
    seo: device.seo ?? specsObj.seo ?? { metaTitle: '', metaDescription: '', keywords: '' },
    specs: specsObj
  };
}

/**
 * Formats a lightweight SQL-projected device summary row (excluding full specs groups,
 * full overview HTML, affiliates, SEO, and expert ratings to minimize Supabase egress).
 */
export function formatDeviceSummary(row) {
  if (!row) return null;
  const brandVal = row.brandName || row.brand || '';
  let rawStatus = (row.status || 'DRAFT').toLowerCase();
  if (rawStatus === 'trashed') rawStatus = 'trash';

  const images = Array.isArray(row.imagesJson) ? row.imagesJson : ['', '', '', ''];
  const imageAlts = Array.isArray(row.imageAltsJson) ? row.imageAltsJson : ['', '', '', ''];
  const quickSpecs =
    row.quickSpecsJson && typeof row.quickSpecsJson === 'object' && !Array.isArray(row.quickSpecsJson)
      ? row.quickSpecsJson
      : {};
  const descriptionExcerpt = typeof row.descriptionExcerpt === 'string' ? row.descriptionExcerpt : '';

  const minimalSpecs = {
    images,
    imageAlts,
    quickSpecs,
    ...(row.os ? { os: row.os } : quickSpecs.os ? { os: quickSpecs.os } : {}),
    ...(quickSpecs.ram ? { ram: quickSpecs.ram } : {}),
    ...(descriptionExcerpt ? { description: descriptionExcerpt } : {}),
  };

  return {
    id: row.id,
    name: row.name,
    brand: brandVal,
    brandName: brandVal,
    price: row.price !== undefined && row.price !== null ? String(row.price) : '',
    rating: row.rating ?? 0,
    isNew: Boolean(row.isNew),
    isTopRated: Boolean(row.isTopRated),
    isFlagship: Boolean(row.isFlagship),
    status: rawStatus,
    batteryMah: row.batteryMah ?? null,
    cameraMainMp: row.cameraMainMp ?? null,
    displaySize: row.displaySize ?? null,
    ramMinGb: row.ramMinGb ?? null,
    ramMaxGb: row.ramMaxGb ?? null,
    chipset: row.chipset ?? quickSpecs.chipset ?? null,
    os: row.os ?? quickSpecs.os ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    images,
    imageAlts,
    quickSpecs,
    description: descriptionExcerpt,
    specs: minimalSpecs,
  };
}

/**
 * Fetches lightweight device summaries for an ordered list of device IDs using PostgreSQL
 * JSONB projections so large overview HTML & detailed spec groups never cross the DB wire.
 * Preserves the caller's exact ID ordering.
 */
async function fetchDeviceSummariesByIds(
  ids,
  { includeExcerpt = false, includeAllImages = false, label = 'devices:summaryByIds' } = {}
) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const start = Date.now();

  // Unit-test fallback when prisma.$queryRaw is not mocked
  if (typeof prisma.$queryRaw !== 'function') {
    const fallbackRows = await prisma.device.findMany({
      where: { id: { in: ids } },
    });
    const byId = new Map(fallbackRows.map((d) => [d.id, formatDevice(d)]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }

  const imagesCol = includeAllImages
    ? Prisma.sql`COALESCE(specs->'images', '[]'::jsonb) AS "imagesJson"`
    : Prisma.sql`CASE WHEN COALESCE(specs->'images'->>0, '') <> '' THEN jsonb_build_array(specs->'images'->>0) ELSE '[]'::jsonb END AS "imagesJson"`;

  const imageAltsCol = includeAllImages
    ? Prisma.sql`COALESCE(specs->'imageAlts', '[]'::jsonb) AS "imageAltsJson"`
    : Prisma.sql`CASE WHEN COALESCE(specs->'imageAlts'->>0, '') <> '' THEN jsonb_build_array(specs->'imageAlts'->>0) ELSE '[]'::jsonb END AS "imageAltsJson"`;

  const excerptCol = includeExcerpt
    ? Prisma.sql`LEFT(COALESCE(specs->>'description', ''), 260) AS "descriptionExcerpt"`
    : Prisma.sql`'' AS "descriptionExcerpt"`;

  const rows = await prisma.$queryRaw(Prisma.sql`
    SELECT
      id,
      name,
      brand AS "brandName",
      price,
      rating,
      "isNew",
      "isTopRated",
      "isFlagship",
      status::text AS status,
      "batteryMah",
      "cameraMainMp",
      "displaySize",
      "ramMinGb",
      "ramMaxGb",
      chipset,
      os,
      "createdAt",
      "updatedAt",
      ${imagesCol},
      ${imageAltsCol},
      COALESCE(specs->'quickSpecs', '{}'::jsonb) AS "quickSpecsJson",
      ${excerptCol}
    FROM "Device"
    WHERE id IN (${Prisma.join(ids)})
  `);

  const byId = new Map((rows || []).map((row) => [row.id, formatDeviceSummary(row)]));
  const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
  logQueryEgress(label, ordered, start);
  return ordered;
}

/**
 * Lightweight ID-only query for slug collision checks (createDevice / updateDevice / duplicateDevice).
 */
export async function getAllDeviceIdsQuery() {
  const start = Date.now();
  const rows = await prisma.device.findMany({
    select: { id: true },
  });
  logQueryEgress('devices:allIds', rows, start);
  return rows.map((r) => r.id);
}

/**
 * Cached lightweight slug index for published devices ({ id, name }) so 404/fuzzy lookups
 * never pull full specs JSON rows across the database pooler.
 */
const getCachedPublishedDeviceSlugIndex = createCachedQuery(
  async () => {
    const start = Date.now();
    const rows = await prisma.device.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, name: true },
    });
    logQueryEgress('devices:publishedSlugIndex', rows, start);
    return rows;
  },
  ['devices:published-slug-index'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

function findFuzzyMatchedDeviceId(slugIndex, rawTargetId, excludeIds = new Set()) {
  const target = String(rawTargetId || '').toLowerCase().trim();
  if (!target) return null;
  const cleanTargetNoSuffix = target.replace(/-\d+$/, '');

  const match = (slugIndex || []).find((d) => {
    const dId = String(d.id || '').toLowerCase();
    if (excludeIds.has(dId)) return false;
    const nameSlug = generateDeviceSlug(d.name);
    const cleanDId = dId.replace(/-\d+$/, '');
    return (
      nameSlug === target ||
      nameSlug === cleanTargetNoSuffix ||
      dId === target ||
      cleanDId === cleanTargetNoSuffix ||
      (cleanTargetNoSuffix.length > 4 && (
        cleanDId.endsWith(cleanTargetNoSuffix) ||
        nameSlug.endsWith(cleanTargetNoSuffix) ||
        cleanTargetNoSuffix.endsWith(cleanDId) ||
        (cleanTargetNoSuffix.length > 5 &&
          (cleanDId.startsWith(cleanTargetNoSuffix) || nameSlug.startsWith(cleanTargetNoSuffix)))
      ))
    );
  });

  return match ? match.id : null;
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getAllDevicesQuery
 * -----------------------------------------------------------------------------
 * @description Admin query: fetches lightweight device summaries (excludes heavy specs JSON & HTML)
 *              with optional server-side sorting, filtering, and pagination.
 * @table `device`
 */
export async function getAllDevicesQuery(options = {}) {
  const {
    sortField = 'createdAt',
    sortOrder = 'desc',
    search = '',
    brand = 'All',
    viewMode = 'all',
    limit = null,
    offset = 0,
  } = typeof options === 'object' && options !== null ? options : {};

  const where = {};

  if (viewMode === 'active') {
    where.status = { not: 'TRASHED' };
  } else if (viewMode === 'trash') {
    where.status = 'TRASHED';
  }

  if (brand && brand !== 'All') {
    where.brandName = { equals: brand, mode: 'insensitive' };
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { brandName: { contains: search, mode: 'insensitive' } }
    ];
  }

  let orderBy = { createdAt: 'desc' };
  const validOrder = sortOrder === 'desc' ? 'desc' : 'asc';

  if (sortField === 'name') {
    orderBy = { name: validOrder };
  } else if (sortField === 'brand') {
    orderBy = { brandName: validOrder };
  } else if (sortField === 'price') {
    orderBy = { price: validOrder };
  } else if (sortField === 'status') {
    orderBy = { status: validOrder };
  } else if (sortField === 'createdAt') {
    orderBy = { createdAt: validOrder };
  }

  const idRows = await prisma.device.findMany({
    where,
    orderBy,
    select: { id: true },
    ...(Number.isInteger(limit) && limit > 0 ? { take: limit, skip: Math.max(0, offset || 0) } : {}),
  });

  const ids = idRows.map((r) => r.id);
  return await fetchDeviceSummariesByIds(ids, { label: 'devices:adminList' });
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getDeviceByIdQuery
 * -----------------------------------------------------------------------------
 * @description Admin query: fetches single full device record by ID/slug for the editor.
 */
export async function getDeviceByIdQuery(id) {
  const start = Date.now();
  const device = await prisma.device.findUnique({
    where: { id },
  });
  const formatted = formatDevice(device);
  logQueryEgress(`devices:adminDetail(${id})`, formatted, start);
  return formatted;
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getPublishedDeviceByIdQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: fetches single full published device by ID/slug.
 *              Uses cached lightweight slug index on miss so 404 probes transfer 0 full rows.
 */
const getCachedPublishedDeviceById = createCachedQuery(
  async (cleanId) => {
    const start = Date.now();
    let device = await prisma.device.findFirst({
      where: {
        id: cleanId,
        status: 'PUBLISHED',
      },
    });

    if (!device) {
      const slugIndex = await getCachedPublishedDeviceSlugIndex();
      const matchedId = findFuzzyMatchedDeviceId(slugIndex, cleanId);
      if (matchedId) {
        device = await prisma.device.findFirst({
          where: { id: matchedId, status: 'PUBLISHED' },
        });
      }
    }

    const formatted = formatDevice(device);
    logQueryEgress(`devices:detail(${cleanId})`, formatted, start);
    return formatted;
  },
  ['devices:published-detail'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getPublishedDeviceByIdQuery(id) {
  if (!id) return null;
  const cleanId = String(id).toLowerCase().trim();
  return await getCachedPublishedDeviceById(cleanId);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getDevicesByIdsQuery
 * -----------------------------------------------------------------------------
 * @description Admin query: fetches multiple devices by array of IDs.
 */
export async function getDevicesByIdsQuery(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const start = Date.now();
  const devices = await prisma.device.findMany({
    where: {
      id: { in: ids }
    },
  });
  const formatted = devices.map(formatDevice);
  logQueryEgress('devices:adminByIds', formatted, start);
  return formatted;
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getPublishedDevicesByIdsQuery
 * -----------------------------------------------------------------------------
 * @description Public query cached per canonical sorted slug-pair/ID list for comparison pages.
 *              Uses lightweight slug index for fuzzy resolution instead of full-table scan.
 */
const getCachedPublishedDevicesBySortedKey = createCachedQuery(
  async (sortedKey) => {
    const cleanIds = String(sortedKey || '').split('|').filter(Boolean);
    if (cleanIds.length === 0) return [];

    const start = Date.now();
    const devices = await prisma.device.findMany({
      where: {
        id: { in: cleanIds },
        status: 'PUBLISHED',
      },
    });

    if (devices.length < cleanIds.length) {
      const matchedIds = new Set(devices.map((d) => d.id.toLowerCase()));
      const missingIds = cleanIds.filter((id) => !matchedIds.has(id));

      if (missingIds.length > 0) {
        const slugIndex = await getCachedPublishedDeviceSlugIndex();
        const fuzzyResolvedIds = [];
        for (const missingId of missingIds) {
          const resolvedId = findFuzzyMatchedDeviceId(slugIndex, missingId, matchedIds);
          if (resolvedId) {
            fuzzyResolvedIds.push(resolvedId);
            matchedIds.add(resolvedId.toLowerCase());
          }
        }
        if (fuzzyResolvedIds.length > 0) {
          const extra = await prisma.device.findMany({
            where: { id: { in: fuzzyResolvedIds }, status: 'PUBLISHED' },
          });
          devices.push(...extra);
        }
      }
    }

    const formatted = devices.map(formatDevice);
    logQueryEgress(`devices:compare(${sortedKey})`, formatted, start);
    return formatted;
  },
  ['devices:published-compare-pair'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getPublishedDevicesByIdsQuery(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const cleanIds = Array.from(
    new Set(ids.map((id) => String(id).toLowerCase().trim()).filter(Boolean))
  ).sort();
  if (cleanIds.length === 0) return [];
  return await getCachedPublishedDevicesBySortedKey(cleanIds.join('|'));
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getPublishedDevicesQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: fetches paginated lightweight device cards
 *              with brand, search, and spec filters evaluated in PostgreSQL.
 */
const getCachedPublishedDevices = createCachedQuery(
  async (serializedKey) => {
    const { limit, query, brand, offset, filters, sort = 'newest' } = JSON.parse(serializedKey);
    const where = buildPublishedDeviceWhere({ query, brand, filters });

    const idRows = await prisma.device.findMany({
      where,
      orderBy:
        sort === 'oldest'
          ? [{ createdAt: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset,
      take: limit,
      select: { id: true },
    });

    return await fetchDeviceSummariesByIds(
      idRows.map((r) => r.id),
      { label: `devices:catalog(limit=${limit},offset=${offset},brand=${brand},sort=${sort})` }
    );
  },
  ['devices:published-catalog'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getPublishedDevicesQuery(
  optionsOrLimit = 10,
  queryParam = '',
  brandParam = 'All',
  offsetParam = 0
) {
  let limit = 10;
  let query = '';
  let brand = 'All';
  let offset = 0;
  let filters = null;

  const rawSort = (typeof optionsOrLimit === 'object' && optionsOrLimit?.sort) || 'newest';
  const sort = rawSort === 'oldest' || rawSort === 'asc' ? 'oldest' : 'newest';

  if (typeof optionsOrLimit === 'object' && optionsOrLimit !== null) {
    limit = Math.min(Math.max(1, Number(optionsOrLimit.limit ?? 10)), 100);
    query = String(optionsOrLimit.query || '').trim();
    brand = String(optionsOrLimit.brand || 'All').trim();
    offset = Math.max(0, Number(optionsOrLimit.offset ?? 0));
    filters = optionsOrLimit.filters || null;
  } else {
    limit = Math.min(Math.max(1, Number(optionsOrLimit ?? 10)), 100);
    query = String(queryParam || '').trim();
    brand = String(brandParam || 'All').trim();
    offset = Math.max(0, Number(offsetParam ?? 0));
  }

  // Canonicalize filter keys for higher cache hit rate
  const normalizedFilters =
    filters && typeof filters === 'object' && Object.keys(filters).length > 0
      ? Object.fromEntries(
          Object.entries(filters)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v])
        )
      : null;

  const key = JSON.stringify({ limit, query, brand, offset, filters: normalizedFilters, sort });
  return await getCachedPublishedDevices(key);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getPublishedDeviceSummariesQuery
 * -----------------------------------------------------------------------------
 * @description Public cached lightweight list of published devices ordered by priority
 *              (top rated -> new -> rating -> updatedAt). Powers `/compare` hub,
 *              related comparisons, and suggested competitors on phone detail pages.
 */
const getCachedPublishedDeviceSummaries = createCachedQuery(
  async (safeLimit) => {
    const idRows = await prisma.device.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [
        { isTopRated: 'desc' },
        { isNew: 'desc' },
        { rating: 'desc' },
        { updatedAt: 'desc' },
      ],
      take: safeLimit,
      select: { id: true },
    });

    return await fetchDeviceSummariesByIds(
      idRows.map((r) => r.id),
      { label: `devices:summaries(limit=${safeLimit})` }
    );
  },
  ['devices:published-summaries'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getPublishedDeviceSummariesQuery(limit = 80) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 80), 120);
  return await getCachedPublishedDeviceSummaries(safeLimit);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getPublishedDevicesCountQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: counts published devices matching filters at DB level.
 */
const getCachedPublishedDevicesCount = createCachedQuery(
  async (serializedKey) => {
    const start = Date.now();
    const { query, brand, filters } = JSON.parse(serializedKey);
    const where = buildPublishedDeviceWhere({ query, brand, filters });
    const count = await prisma.device.count({ where });
    logQueryEgress(`devices:count(brand=${brand})`, { count }, start);
    return count;
  },
  ['devices:published-count'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getPublishedDevicesCountQuery(optionsOrQuery = '', brandParam = 'All') {
  let query = '';
  let brand = 'All';
  let filters = null;

  if (typeof optionsOrQuery === 'object' && optionsOrQuery !== null) {
    query = String(optionsOrQuery.query || '').trim();
    brand = String(optionsOrQuery.brand || 'All').trim();
    filters = optionsOrQuery.filters || null;
  } else {
    query = String(optionsOrQuery || '').trim();
    brand = String(brandParam || 'All').trim();
  }

  const normalizedFilters =
    filters && typeof filters === 'object' && Object.keys(filters).length > 0
      ? Object.fromEntries(
          Object.entries(filters)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v])
        )
      : null;

  const key = JSON.stringify({ query, brand, filters: normalizedFilters });
  return await getCachedPublishedDevicesCount(key);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getDeviceBrandCountsQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: aggregates published device counts via SQL GROUP BY
 *              (replaces full-table findMany that previously transferred ~665 KB/request).
 */
const getCachedDeviceBrandCounts = createCachedQuery(
  async () => {
    const start = Date.now();
    const grouped = await prisma.device.groupBy({
      by: ['brandName'],
      where: { status: 'PUBLISHED' },
      _count: { id: true },
    });

    let total = 0;
    const counts = { All: 0 };
    for (const row of grouped || []) {
      const count = row._count?.id || 0;
      total += count;
      if (row.brandName) {
        counts[row.brandName] = count;
      }
    }
    counts.All = total;
    logQueryEgress('devices:brandCounts', counts, start);
    return counts;
  },
  ['devices:brand-counts'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES, CACHE_TAGS.BRANDS] }
);

export async function getDeviceBrandCountsQuery() {
  return await getCachedDeviceBrandCounts();
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getNewArrivalsQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: fetches lightweight summaries for `isNew: true` devices
 *              (including a 260-char description excerpt for HeroCarousel, excluding full specs/HTML).
 */
const getCachedNewArrivals = createCachedQuery(
  async (safeLimit) => {
    const idRows = await prisma.device.findMany({
      where: { status: 'PUBLISHED', isNew: true },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      select: { id: true },
    });

    return await fetchDeviceSummariesByIds(
      idRows.map((r) => r.id),
      { includeExcerpt: true, includeAllImages: true, label: `devices:newArrivals(limit=${safeLimit})` }
    );
  },
  ['devices:new-arrivals'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getNewArrivalsQuery(limit = 6) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 6), 20);
  return await getCachedNewArrivals(safeLimit);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getTopRatedDevicesQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: fetches lightweight summaries for `isTopRated: true` devices.
 */
const getCachedTopRatedDevices = createCachedQuery(
  async (safeLimit) => {
    const idRows = await prisma.device.findMany({
      where: { status: 'PUBLISHED', isTopRated: true },
      orderBy: { rating: 'desc' },
      take: safeLimit,
      select: { id: true },
    });

    return await fetchDeviceSummariesByIds(
      idRows.map((r) => r.id),
      { label: `devices:topRated(limit=${safeLimit})` }
    );
  },
  ['devices:top-rated'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getTopRatedDevicesQuery(limit = 3) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 3), 20);
  return await getCachedTopRatedDevices(safeLimit);
}

/**
 * -----------------------------------------------------------------------------
 * QUERY: getFlagshipDevicesQuery
 * -----------------------------------------------------------------------------
 * @description Public cached query: fetches lightweight summaries for `isFlagship: true`
 *              published devices ordered by rating desc, updatedAt desc.
 */
const getCachedFlagshipDevices = createCachedQuery(
  async (safeLimit) => {
    const idRows = await prisma.device.findMany({
      where: { status: 'PUBLISHED', isFlagship: true },
      orderBy: [{ rating: 'desc' }, { updatedAt: 'desc' }],
      take: safeLimit,
      select: { id: true },
    });

    return await fetchDeviceSummariesByIds(
      idRows.map((r) => r.id),
      { includeExcerpt: true, includeAllImages: true, label: `devices:flagship(limit=${safeLimit})` }
    );
  },
  ['devices:flagship'],
  { revalidate: PUBLIC_CACHE_REVALIDATE, tags: [CACHE_TAGS.DEVICES] }
);

export async function getFlagshipDevicesQuery(limit = 5) {
  const safeLimit = Math.min(Math.max(1, Number(limit) || 5), 20);
  return await getCachedFlagshipDevices(safeLimit);
}

/**
 * -----------------------------------------------------------------------------
 * MUTATION QUERIES (create / update / delete / trash / restore / reassign)
 * -----------------------------------------------------------------------------
 */
export async function createDeviceQuery(data) {
  const payload = { ...data };
  if (payload.status) {
    const s = payload.status.toUpperCase();
    payload.status = (s === 'TRASH' || s === 'TRASHED') ? 'TRASHED' : s;
  }
  if (payload.brand && !payload.brandName) {
    payload.brandName = payload.brand;
    delete payload.brand;
  }
  if (payload.specs) {
    payload.specs = prepareDeviceSpecsForSave(payload.specs);
    const normalized = normalizeDeviceFilterValues(payload.specs);
    Object.assign(payload, normalized);
  }
  const created = await prisma.device.create({ data: payload });
  return formatDevice(created);
}

export async function updateDeviceQuery(id, data) {
  const payload = { ...data };
  if (payload.status) {
    const s = payload.status.toUpperCase();
    payload.status = (s === 'TRASH' || s === 'TRASHED') ? 'TRASHED' : s;
  }
  if (payload.brand && !payload.brandName) {
    payload.brandName = payload.brand;
    delete payload.brand;
  }
  if (payload.specs) {
    payload.specs = prepareDeviceSpecsForSave(payload.specs);
    const normalized = normalizeDeviceFilterValues(payload.specs);
    Object.assign(payload, normalized);
  }
  const updated = await prisma.device.update({
    where: { id },
    data: payload
  });
  return formatDevice(updated);
}

export async function deleteDeviceQuery(id) {
  return await prisma.device.delete({
    where: { id }
  });
}

export async function trashDeviceQuery(id) {
  const updated = await prisma.device.update({
    where: { id },
    data: { status: 'TRASHED' }
  });
  return formatDevice(updated);
}

export async function restoreDeviceQuery(id) {
  const updated = await prisma.device.update({
    where: { id },
    data: { status: 'DRAFT' }
  });
  return formatDevice(updated);
}

export async function reassignDeviceBrandQuery(oldBrand, newBrand) {
  return await prisma.device.updateMany({
    where: { brandName: oldBrand },
    data: { brandName: newBrand }
  });
}
