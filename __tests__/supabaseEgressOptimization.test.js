// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { estimatePayloadBytes, logQueryEgress } from '@/lib/db/query-logger';
import { CACHE_TAGS, PUBLIC_CACHE_REVALIDATE } from '@/lib/db/cache-tags';
import { proxy, config as proxyConfig } from '@/proxy';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    device: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      groupBy: vi.fn(),
      count: vi.fn(),
    },
    blog: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      groupBy: vi.fn(),
      count: vi.fn(),
    },
    $queryRaw: vi.fn(),
  },
}));

vi.mock('@/lib/prisma', () => ({
  default: prismaMock,
}));

import {
  formatDeviceSummary,
  getDeviceBrandCountsQuery,
  getPublishedDevicesQuery,
  getPublishedDeviceByIdQuery,
  getAllDevicesQuery,
  getAllDeviceIdsQuery,
} from '@/queries/devices';
import {
  getAllBlogs,
  getPublishedBlogs,
  getPublishedBlogBySlugQuery,
} from '@/queries/blogs';
import { getPublicSearchIndexQuery } from '@/queries/search';

describe('Supabase Egress Optimization (P0 & P1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses SQL groupBy instead of full-table findMany for getDeviceBrandCountsQuery', async () => {
    prismaMock.device.groupBy.mockResolvedValue([
      { brandName: 'Samsung', _count: { id: 18 } },
      { brandName: 'Apple', _count: { id: 9 } },
    ]);

    const counts = await getDeviceBrandCountsQuery();
    expect(prismaMock.device.groupBy).toHaveBeenCalledWith({
      by: ['brandName'],
      where: { status: 'PUBLISHED' },
      _count: { id: true },
    });
    expect(prismaMock.device.findMany).not.toHaveBeenCalled();
    expect(counts).toEqual({ All: 27, Samsung: 18, Apple: 9 });
  });

  it('uses lightweight JSONB summary projection for catalog and dashboard device lists (excludes heavy description/specs)', async () => {
    prismaMock.device.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    prismaMock.$queryRaw.mockResolvedValue([
      {
        id: 'p1',
        name: 'Galaxy S26 Ultra',
        brandName: 'Samsung',
        price: '$1,299',
        rating: 4.9,
        isNew: true,
        isTopRated: true,
        status: 'PUBLISHED',
        batteryMah: 5000,
        cameraMainMp: 200,
        displaySize: 6.9,
        ramMinGb: 12,
        ramMaxGb: 16,
        chipset: 'Snapdragon 8 Elite Gen 5',
        os: 'Android 16',
        imagesJson: ['https://cdn.example.com/s26.webp'],
        imageAltsJson: ['Galaxy S26 Ultra'],
        quickSpecsJson: { chipset: 'Snapdragon 8 Elite Gen 5', camera: '200MP' },
        descriptionExcerpt: '',
      },
    ]);

    const catalog = await getPublishedDevicesQuery({ limit: 12, offset: 0 });
    expect(prismaMock.device.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: { id: true },
        take: 12,
        skip: 0,
      })
    );
    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(catalog).toHaveLength(1);
    expect(catalog[0].images).toEqual(['https://cdn.example.com/s26.webp']);
    expect(catalog[0].specs.affiliates).toBeUndefined();
    expect(catalog[0].specs.seo).toBeUndefined();
    expect(estimatePayloadBytes(catalog)).toBeLessThan(100 * 1024);

    // Dashboard list supports server-side pagination and lightweight projection
    await getAllDevicesQuery({ limit: 20, offset: 20 });
    expect(prismaMock.device.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        select: { id: true },
        take: 20,
        skip: 20,
      })
    );
  });

  it('uses lightweight slug index (not full specs rows) on 404 device lookup', async () => {
    prismaMock.device.findFirst.mockResolvedValue(null);
    prismaMock.device.findMany.mockResolvedValue([
      { id: 'iphone-18-pro-max', name: 'iPhone 18 Pro Max' },
    ]);

    const result = await getPublishedDeviceByIdQuery('nonexistent-bot-probe-xyz');
    expect(result).toBeNull();
    expect(prismaMock.device.findMany).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED' },
      select: { id: true, name: true },
    });
  });

  it('selects IDs only for slug collision checks via getAllDeviceIdsQuery', async () => {
    prismaMock.device.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    const ids = await getAllDeviceIdsQuery();
    expect(ids).toEqual(['a', 'b']);
    expect(prismaMock.device.findMany).toHaveBeenCalledWith({ select: { id: true } });
  });

  it('excludes full blog HTML content & seo from list queries and uses slug index for detail lookups', async () => {
    prismaMock.blog.findMany.mockResolvedValue([
      { id: 1, title: 'Hello World', status: 'PUBLISHED', category: 'Tech', date: 'Dec 1' },
    ]);

    await getPublishedBlogs({ limit: 10 });
    const listCall = prismaMock.blog.findMany.mock.calls[0][0];
    expect(listCall.select).toBeDefined();
    expect(listCall.select.content).toBeUndefined();
    expect(listCall.select.seo).toBeUndefined();

    await getAllBlogs();
    const adminCall = prismaMock.blog.findMany.mock.calls[1][0];
    expect(adminCall.select.content).toBeUndefined();

    // Detail lookup by slug resolves ID via lightweight `{ id, title }` select first
    prismaMock.blog.findMany.mockResolvedValueOnce([{ id: 7, title: 'My Great Article' }]);
    prismaMock.blog.findFirst.mockResolvedValueOnce({
      id: 7,
      title: 'My Great Article',
      content: '<p>Full HTML</p>',
      status: 'PUBLISHED',
    });

    const detail = await getPublishedBlogBySlugQuery('my-great-article');
    expect(detail?.content).toBe('<p>Full HTML</p>');
    expect(prismaMock.blog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ select: { id: true, title: true } })
    );
  });

  it('builds minimal search snapshot without specs or blog content', async () => {
    prismaMock.device.findMany.mockResolvedValue([
      { id: 'galaxy-s26', name: 'Galaxy S26', brandName: 'Samsung' },
    ]);
    prismaMock.blog.findMany.mockResolvedValue([
      { id: 5, title: 'Camera Guide', category: 'Tech' },
    ]);

    const snapshot = await getPublicSearchIndexQuery();
    expect(snapshot.devices).toEqual([
      { id: 'galaxy-s26', slug: 'galaxy-s26', name: 'Galaxy S26', brand: 'Samsung' },
    ]);
    expect(snapshot.blogs[0].slug).toBe('camera-guide');
    expect(estimatePayloadBytes(snapshot)).toBeLessThan(10 * 1024);
  });

  it('scopes proxy middleware strictly to protected routes and fast-paths unauthenticated requests', async () => {
    expect(proxyConfig.matcher).toEqual([
      '/dashboard/:path*',
      '/activities/:path*',
      '/profile/:path*',
      '/api/backup/:path*',
    ]);

    const publicReq = {
      nextUrl: { pathname: '/phones/samsung/samsung-galaxy-s26-ultra', clone: () => ({ pathname: '' }) },
      cookies: { getAll: () => [] },
    };
    const publicRes = await proxy(publicReq);
    expect(publicRes.status).toBe(200);

    const unauthDashReq = {
      nextUrl: {
        pathname: '/dashboard/phones',
        clone: () => new URL('https://sphinix.xyz/dashboard/phones'),
      },
      cookies: { getAll: () => [] },
    };
    const unauthDashRes = await proxy(unauthDashReq);
    expect(unauthDashRes.status).toBe(307);
    expect(unauthDashRes.headers.get('location')).toBe('https://sphinix.xyz/login');
  });

  it('exports 1-hour public cache TTL, canonical tags, and dev egress logger metrics', () => {
    expect(PUBLIC_CACHE_REVALIDATE).toBe(3600);
    expect(CACHE_TAGS.DEVICES).toBe('devices');
    expect(CACHE_TAGS.BLOGS).toBe('blogs');

    const prevDebug = process.env.DEBUG_DB_EGRESS;
    process.env.DEBUG_DB_EGRESS = 'true';
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const stats = logQueryEgress('test:catalog', [formatDeviceSummary({ id: 'a', name: 'A', brand: 'B', price: '$100' })], Date.now());
    expect(stats.rows).toBe(1);
    expect(stats.bytes).toBeGreaterThan(0);
    expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining('[DB Egress] test:catalog'));

    infoSpy.mockRestore();
    if (prevDebug === undefined) delete process.env.DEBUG_DB_EGRESS;
    else process.env.DEBUG_DB_EGRESS = prevDebug;
  });

  it('orders getPublishedDevicesQuery newest-first by default and supports oldest/newest sort options', async () => {
    prismaMock.device.findMany.mockResolvedValue([]);

    // Default (no sort passed) -> descending (newest first)
    await getPublishedDevicesQuery({ limit: 4 });
    expect(prismaMock.device.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
    );

    // Explicit oldest / asc -> ascending (oldest first)
    await getPublishedDevicesQuery({ limit: 4, sort: 'oldest' });
    expect(prismaMock.device.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    );

    await getPublishedDevicesQuery({ limit: 4, sort: 'asc' });
    expect(prismaMock.device.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    );

    // Explicit newest / desc -> descending (newest first)
    await getPublishedDevicesQuery({ limit: 4, sort: 'newest' });
    expect(prismaMock.device.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
    );
  });
});
