// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/actions/auth', () => ({
  verifySession: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('@/queries/blogs', () => ({
  getAllBlogs: vi.fn().mockResolvedValue([{ id: 1 }]),
  getBlogById: vi.fn().mockResolvedValue({ id: 1, title: 'Draft' }),
  getBlogBySlugQuery: vi.fn().mockResolvedValue({ id: 1, title: 'Draft' }),
  createBlogQuery: vi.fn().mockResolvedValue({ id: 1 }),
  updateBlogById: vi.fn().mockResolvedValue({ id: 1 }),
  deleteBlogById: vi.fn().mockResolvedValue({ id: 1 }),
  updateBlogCategory: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/queries/devices', () => ({
  getAllDevicesQuery: vi.fn().mockResolvedValue([{ id: 'p1', name: 'Phone' }]),
  getAllDeviceIdsQuery: vi.fn().mockResolvedValue(['p1']),
  getDeviceByIdQuery: vi.fn().mockResolvedValue({ id: 'p1', name: 'Phone', status: 'draft', specs: {} }),
  getDevicesByIdsQuery: vi.fn().mockResolvedValue([]),
  createDeviceQuery: vi.fn().mockResolvedValue({ id: 'p2' }),
  updateDeviceQuery: vi.fn().mockResolvedValue({ id: 'p1' }),
  deleteDeviceQuery: vi.fn().mockResolvedValue({ id: 'p1' }),
  trashDeviceQuery: vi.fn().mockResolvedValue({ id: 'p1' }),
  restoreDeviceQuery: vi.fn().mockResolvedValue({ id: 'p1' }),
  reassignDeviceBrandQuery: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/queries/categories', () => ({
  getAllCategoriesQuery: vi.fn().mockResolvedValue([]),
  getCategoryByNameQuery: vi.fn().mockResolvedValue(null),
  createCategoryQuery: vi.fn().mockResolvedValue({ id: 1 }),
  updateCategoryQuery: vi.fn().mockResolvedValue({ id: 1 }),
  deleteCategoryQuery: vi.fn().mockResolvedValue({ id: 1 }),
}));

vi.mock('@/queries/device-filters', () => ({
  getDeviceFiltersQuery: vi.fn().mockResolvedValue([
    { id: 'f1', title: 'RAM', attributeSlug: 'ram', options: ['8GB'] },
    { id: 'f2', title: 'Storage', attributeSlug: 'storage', options: ['128GB'] },
  ]),
  saveDeviceFiltersBatchQuery: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/r2-client', () => ({
  r2Client: { send: vi.fn().mockResolvedValue({ Contents: [] }) },
  R2_BUCKET_NAME: 'test-bucket',
  R2_PUBLIC_DOMAIN: 'https://cdn.example.com',
}));

vi.mock('@/lib/ai/text-generator', () => ({
  generateText: vi.fn().mockResolvedValue('<p>Hello</p>'),
}));

vi.mock('@/lib/ai/jina-scraper', () => ({
  fetchPageContentWithJina: vi.fn().mockResolvedValue({ title: 'Title', text: 'Body' }),
  searchWebWithJina: vi.fn().mockResolvedValue({ text: 'Result' }),
}));

vi.mock('@/actions/settings', () => ({
  getSettings: vi.fn().mockResolvedValue({ analytics: {} }),
}));

vi.mock('@/lib/server-settings', () => ({
  getServerAiConfig: vi.fn().mockResolvedValue({ enableAiFeatures: true, systemPrompt: 'Test prompt' }),
}));

vi.mock('@/actions/device-attributes', () => ({
  getDeviceAttributes: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/lib/analytics/google-clients', () => ({
  getGoogleApiClients: vi.fn().mockResolvedValue(null),
}));

import { verifySession } from '@/actions/auth';
import { requireRole, hasAllowedRole, ROLE_GROUPS } from '@/lib/auth-guards';
import {
  allBlogs,
  getBlogById,
  createBlog,
  updateBlog,
  trashBlog,
  restoreBlog,
  deleteBlog,
  updateBlogCategoryAction,
  duplicateBlog,
} from '@/actions/blogs';
import {
  getDevices,
  getDeviceById,
  createDevice,
  updateDevice,
  trashDevice,
  restoreDevice,
  deleteDevice,
  reassignDeviceBrand,
  duplicateDevice,
} from '@/actions/devices';
import { createCategory, updateCategory, deleteCategory } from '@/actions/categories';
import { uploadMediaFromUrl, listR2MediaObjects } from '@/actions/media-actions';
import { generateBlogFromTitle, generateBlogFromUrl } from '@/actions/ai/blog-actions';
import { generateDeviceData, scrapeSourceUrl } from '@/actions/ai/device-actions';
import { generateSEOFromContent, generateDeviceSEO } from '@/actions/ai/seo-actions';
import { getGoogleMetrics } from '@/actions/analytics';
import { saveDeviceFilters } from '@/actions/device-filters';

describe('Issue 1: RBAC enforcement across server actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('hasAllowedRole & requireRole helper', () => {
    it('rejects null, undefined, primitives, and Normal users', async () => {
      expect(hasAllowedRole(null, ROLE_GROUPS.EDITORIAL)).toBe(false);
      expect(hasAllowedRole(true, ROLE_GROUPS.EDITORIAL)).toBe(false);
      expect(hasAllowedRole({ id: 'u1', role: 'Normal' }, ROLE_GROUPS.EDITORIAL)).toBe(false);
      expect(hasAllowedRole({ id: 'u1', role: '' }, ROLE_GROUPS.EDITORIAL)).toBe(false);

      verifySession.mockResolvedValue({ id: 'u1', role: 'Normal' });
      await expect(requireRole(ROLE_GROUPS.EDITORIAL)).rejects.toThrow(/Unauthorized/i);
    });

    it('accepts Admin, Moderator, and ContentWriter case-insensitively', async () => {
      for (const role of ['Admin', 'Moderator', 'ContentWriter', 'admin']) {
        verifySession.mockResolvedValue({ id: 'u1', role });
        const user = await requireRole(ROLE_GROUPS.EDITORIAL);
        expect(user.role).toBe(role);
      }
    });
  });

  describe('Normal user is blocked from all non-public server actions', () => {
    beforeEach(() => {
      verifySession.mockResolvedValue({ id: 'normal-1', email: 'n@example.com', role: 'Normal' });
    });

    it('blocks Normal user on blog admin reads and mutations', async () => {
      expect(await allBlogs()).toEqual([]);
      expect(await getBlogById(1)).toBeNull();
      expect((await createBlog({ title: 'Hack' })).success).toBe(false);
      expect((await updateBlog(1, { title: 'Hack' })).success).toBe(false);
      expect((await trashBlog(1)).success).toBe(false);
      expect((await restoreBlog(1)).success).toBe(false);
      expect((await deleteBlog(1)).success).toBe(false);
      expect((await updateBlogCategoryAction('Tech', 'Spam')).success).toBe(false);
      expect((await duplicateBlog(1)).success).toBe(false);
    });

    it('blocks Normal user on device admin reads and mutations', async () => {
      expect(await getDevices()).toEqual([]);
      expect(await getDeviceById('p1')).toBeNull();
      expect((await createDevice({ name: 'Fake', brand: 'X' })).success).toBe(false);
      expect((await updateDevice('p1', { name: 'Hacked' })).success).toBe(false);
      expect((await trashDevice('p1')).success).toBe(false);
      expect((await restoreDevice('p1')).success).toBe(false);
      expect((await deleteDevice('p1')).success).toBe(false);
      expect((await reassignDeviceBrand('A', 'B')).success).toBe(false);
      expect((await duplicateDevice('p1')).success).toBe(false);
    });

    it('blocks Normal user on categories, media, analytics, and filters', async () => {
      expect((await createCategory('Hacked')).success).toBe(false);
      expect((await updateCategory('Tech', 'Hacked')).success).toBe(false);
      expect((await deleteCategory('Tech')).success).toBe(false);
      expect((await uploadMediaFromUrl({ mediaUrl: 'https://example.com/a.jpg' })).success).toBe(false);
      expect((await listR2MediaObjects()).success).toBe(false);
      expect((await getGoogleMetrics()).error).toMatch(/Unauthorized/i);
      expect((await saveDeviceFilters([])).success).toBe(false);
    });

    it('blocks Normal user on all AI actions', async () => {
      expect((await generateBlogFromTitle('Test')).success).toBe(false);
      expect((await generateBlogFromUrl('https://example.com')).success).toBe(false);
      expect((await generateDeviceData('Phone', 'Brand')).success).toBe(false);
      expect((await scrapeSourceUrl('https://example.com')).success).toBe(false);
      expect((await generateSEOFromContent('<p>x</p>', 'Title')).success).toBe(false);
      expect((await generateDeviceSEO('Phone', 'Brand', 'Desc')).success).toBe(false);
    });
  });

  describe('ContentWriter permissions and restrictions', () => {
    beforeEach(() => {
      verifySession.mockResolvedValue({ id: 'cw-1', email: 'cw@example.com', role: 'ContentWriter' });
    });

    it('allows ContentWriter to create/update/trash content and use AI', async () => {
      expect((await createBlog({ title: 'Legit Post' })).success).toBe(true);
      expect((await trashBlog(1)).success).toBe(true);
      expect((await createDevice({ name: 'Pixel 10', brand: 'Google' })).success).toBe(true);
      expect((await trashDevice('p1')).success).toBe(true);
      expect((await createCategory('Guides')).success).toBe(true);
      expect((await generateBlogFromTitle('Legit AI Draft')).success).toBe(true);
    });

    it('blocks ContentWriter from permanent delete and brand reassignment', async () => {
      expect((await deleteBlog(1)).success).toBe(false);
      expect((await deleteDevice('p1')).success).toBe(false);
      expect((await reassignDeviceBrand('A', 'B')).success).toBe(false);
    });

    it('enforces server-side filter restrictions for ContentWriter', async () => {
      // Deleting an existing filter is blocked
      const delRes = await saveDeviceFilters([{ id: 'f1', title: 'RAM', attributeSlug: 'ram', options: ['8GB'] }]);
      expect(delRes.success).toBe(false);

      // Reordering existing filters is blocked
      const reorderRes = await saveDeviceFilters([
        { id: 'f2', title: 'Storage', attributeSlug: 'storage', options: ['128GB'] },
        { id: 'f1', title: 'RAM', attributeSlug: 'ram', options: ['8GB'] },
      ]);
      expect(reorderRes.success).toBe(false);

      // Renaming an existing filter is blocked
      const renameRes = await saveDeviceFilters([
        { id: 'f1', title: 'Memory', attributeSlug: 'ram', options: ['8GB'] },
        { id: 'f2', title: 'Storage', attributeSlug: 'storage', options: ['128GB'] },
      ]);
      expect(renameRes.success).toBe(false);

      // Adding a new filter and updating options while keeping existing titles & order is allowed
      const validRes = await saveDeviceFilters([
        { id: 'f1', title: 'RAM', attributeSlug: 'ram', options: ['8GB', '16GB'] },
        { id: 'f2', title: 'Storage', attributeSlug: 'storage', options: ['128GB'] },
        { id: 'f3', title: 'Battery', attributeSlug: 'battery', options: ['5000mAh'] },
      ]);
      expect(validRes.success).toBe(true);
    });
  });
});
