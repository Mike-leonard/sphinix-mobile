// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { prismaMock, verifySessionMock } = vi.hoisted(() => ({
  prismaMock: {
    device: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $queryRaw: vi.fn(),
  },
  verifySessionMock: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ default: prismaMock }));
vi.mock('@/actions/auth', () => ({ verifySession: verifySessionMock }));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn) => fn,
}));

import {
  formatDevice,
  formatDeviceSummary,
  getFlagshipDevicesQuery,
} from '@/queries/devices';
import {
  getFlagshipDevices,
  createDevice,
  updateDevice,
} from '@/actions/devices';

describe('Flagship device query & server actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifySessionMock.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
  });

  it('defaults existing devices without isFlagship to false in formatDevice and formatDeviceSummary', () => {
    const full = formatDevice({ id: 'old-1', name: 'Old Phone', brandName: 'Brand', price: '$500', status: 'PUBLISHED', specs: {} });
    const summary = formatDeviceSummary({ id: 'old-1', name: 'Old Phone', brandName: 'Brand', price: '$500', status: 'PUBLISHED' });

    expect(full.isFlagship).toBe(false);
    expect(summary.isFlagship).toBe(false);
  });

  it('queries published flagship devices ordered by rating desc then updatedAt desc with limit', async () => {
    prismaMock.device.findMany.mockResolvedValue([{ id: 's26-ultra' }, { id: 'iphone-18-pro' }]);
    prismaMock.$queryRaw.mockResolvedValue([
      {
        id: 's26-ultra',
        name: 'Galaxy S26 Ultra',
        brandName: 'Samsung',
        price: '$1,299',
        rating: 4.9,
        isNew: true,
        isTopRated: true,
        isFlagship: true,
        status: 'PUBLISHED',
        imagesJson: ['https://cdn.example.com/s26.webp'],
        imageAltsJson: ['Galaxy S26 Ultra'],
        quickSpecsJson: { chipset: 'Snapdragon 8 Elite' },
        descriptionExcerpt: 'Flagship phone.',
      },
      {
        id: 'iphone-18-pro',
        name: 'iPhone 18 Pro',
        brandName: 'Apple',
        price: '$1,199',
        rating: 4.8,
        isNew: false,
        isTopRated: true,
        isFlagship: true,
        status: 'PUBLISHED',
        imagesJson: ['https://cdn.example.com/iphone18.webp'],
        imageAltsJson: ['iPhone 18 Pro'],
        quickSpecsJson: { chipset: 'A20 Pro' },
        descriptionExcerpt: 'Pro flagship.',
      },
    ]);

    const res = await getFlagshipDevicesQuery(5);
    expect(prismaMock.device.findMany).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED', isFlagship: true },
      orderBy: [{ rating: 'desc' }, { updatedAt: 'desc' }],
      take: 5,
      select: { id: true },
    });
    expect(res).toHaveLength(2);
    expect(res[0].id).toBe('s26-ultra');
    expect(res[0].isFlagship).toBe(true);
    expect(res[1].id).toBe('iphone-18-pro');

    // Action wrapper getFlagshipDevices() defaults to limit 5
    const actionRes = await getFlagshipDevices();
    expect(actionRes).toHaveLength(2);
  });

  it('persists isFlagship on createDevice and toggles add/remove via updateDevice', async () => {
    prismaMock.device.findMany.mockResolvedValue([]);
    prismaMock.device.create.mockImplementation(async ({ data }) => ({ ...data, status: 'PUBLISHED' }));

    // 1. Create with isFlagship: true
    const createRes = await createDevice({
      name: 'Find X9 Pro',
      brand: 'Oppo',
      price: '$999',
      isNew: false,
      isTopRated: false,
      isFlagship: true,
      status: 'published',
      specs: {},
    });
    expect(createRes.success).toBe(true);
    expect(prismaMock.device.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isFlagship: true }),
      })
    );

    // 2. Unmark via updateDevice -> isFlagship: false
    prismaMock.device.findUnique.mockResolvedValue({
      id: 'find-x9-pro',
      name: 'Find X9 Pro',
      brandName: 'Oppo',
      price: '$999',
      rating: 4.7,
      isNew: false,
      isTopRated: false,
      isFlagship: true,
      status: 'PUBLISHED',
      specs: {},
    });
    prismaMock.device.update.mockImplementation(async ({ data }) => ({ id: 'find-x9-pro', ...data, status: 'PUBLISHED' }));

    const removeRes = await updateDevice('find-x9-pro', { isFlagship: false });
    expect(removeRes.success).toBe(true);
    expect(prismaMock.device.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'find-x9-pro' },
        data: expect.objectContaining({ isFlagship: false }),
      })
    );

    // 3. After unmarking, flagship query returns empty
    prismaMock.device.findMany.mockResolvedValue([]);
    const afterRemove = await getFlagshipDevices();
    expect(afterRemove).toEqual([]);
  });
});
