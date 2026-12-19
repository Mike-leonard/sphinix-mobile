import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { getDevicesMock } = vi.hoisted(() => ({
  getDevicesMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/phones',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }) => <a href={href} {...props}>{children}</a>,
}));

vi.mock('next/image', () => ({
  default: ({ src, alt, fill, unoptimized, ...props }) => <img src={src} alt={alt} {...props} />,
}));

vi.mock('@/actions/devices', () => ({
  getDevices: getDevicesMock,
  deleteDevice: vi.fn(async () => ({ success: true })),
  trashDevice: vi.fn(async () => ({ success: true })),
  restoreDevice: vi.fn(async () => ({ success: true })),
  updateDevice: vi.fn(async () => ({ success: true })),
  duplicateDevice: vi.fn(async () => ({ success: true, data: null })),
}));

import DevicesManager from '@/app/dashboard/phones/_components/manager/DevicesManager';

const STORAGE_KEY = 'sphinix:devices-sort';

const SAMPLE_DEVICES = [
  {
    id: 'galaxy-s25',
    name: 'Galaxy S25',
    brand: 'Samsung',
    price: '$999',
    status: 'published',
    createdAt: '2026-01-15T10:00:00.000Z',
    specs: { quickSpecs: { chipset: 'Snapdragon 8 Elite' } },
  },
  {
    id: 'iphone-17',
    name: 'iPhone 17',
    brand: 'Apple',
    price: '$1199',
    status: 'draft',
    createdAt: '2026-03-20T10:00:00.000Z',
    specs: { quickSpecs: { chipset: 'Apple A19' } },
  },
  {
    id: 'pixel-10',
    name: 'Pixel 10',
    brand: 'Google',
    price: '$799',
    status: 'published',
    createdAt: '2026-02-10T10:00:00.000Z',
    specs: { quickSpecs: { chipset: 'Tensor G5' } },
  },
];

function getRenderedDeviceNames(container) {
  const rows = container.querySelectorAll('tbody tr');
  return Array.from(rows).map((row) => {
    const link = row.querySelector('td:nth-child(2) a');
    return link ? link.textContent.trim() : '';
  });
}

function getHighlightedHeaderText(container) {
  const headers = Array.from(container.querySelectorAll('thead th'));
  const active = headers.find((th) => th.querySelector('svg')?.getAttribute('class')?.includes('text-brand-600'));
  return active ? active.textContent.trim() : null;
}

describe('DevicesManager sort persistence across refresh', () => {
  beforeEach(() => {
    window.localStorage.clear();
    getDevicesMock.mockReset();
    getDevicesMock.mockResolvedValue(SAMPLE_DEVICES);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists Brand desc across remount/refresh and keeps header highlight and row order', async () => {
    const { container, unmount } = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    // Default: Model Name asc (Galaxy S25, iPhone 17, Pixel 10)
    expect(getRenderedDeviceNames(container)).toEqual(['Galaxy S25', 'iPhone 17', 'Pixel 10']);
    expect(getHighlightedHeaderText(container)).toBe('Model Name');

    // Click Brand twice -> asc then desc
    const brandHeader = screen.getByText('Brand');
    fireEvent.click(brandHeader);
    expect(getRenderedDeviceNames(container)).toEqual(['iPhone 17', 'Pixel 10', 'Galaxy S25']);

    fireEvent.click(brandHeader);
    expect(getRenderedDeviceNames(container)).toEqual(['Galaxy S25', 'Pixel 10', 'iPhone 17']);
    expect(getHighlightedHeaderText(container)).toBe('Brand');

    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY))).toEqual({
      sortField: 'brand',
      sortOrder: 'desc',
    });

    await waitFor(() => {
      expect(getDevicesMock).toHaveBeenLastCalledWith({
        sortField: 'brand',
        sortOrder: 'desc',
        search: '',
        brand: 'All',
        viewMode: 'all',
      });
    });

    // Simulate page refresh (unmount and remount)
    unmount();
    const { container: refreshedContainer } = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    await waitFor(() => {
      expect(getHighlightedHeaderText(refreshedContainer)).toBe('Brand');
      expect(getRenderedDeviceNames(refreshedContainer)).toEqual(['Galaxy S25', 'Pixel 10', 'iPhone 17']);
    });
  });

  it('persists Est. Price asc across navigation away/back and repeated refreshes', async () => {
    const first = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    fireEvent.click(screen.getByText('Est. Price'));
    expect(getRenderedDeviceNames(first.container)).toEqual(['Pixel 10', 'Galaxy S25', 'iPhone 17']);
    first.unmount();

    // Return from edit page
    const second = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );
    await waitFor(() => {
      expect(getHighlightedHeaderText(second.container)).toBe('Est. Price');
      expect(getRenderedDeviceNames(second.container)).toEqual(['Pixel 10', 'Galaxy S25', 'iPhone 17']);
    });
    second.unmount();

    // Refresh again
    const third = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );
    await waitFor(() => {
      expect(getHighlightedHeaderText(third.container)).toBe('Est. Price');
      expect(getRenderedDeviceNames(third.container)).toEqual(['Pixel 10', 'Galaxy S25', 'iPhone 17']);
    });
  });

  it('persists Created At desc across reopening /dashboard/phones', async () => {
    const first = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    const createdHeader = screen.getByText('Created At');
    fireEvent.click(createdHeader); // asc
    fireEvent.click(createdHeader); // desc
    expect(getRenderedDeviceNames(first.container)).toEqual(['iPhone 17', 'Pixel 10', 'Galaxy S25']);
    first.unmount();

    const reopened = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );
    await waitFor(() => {
      expect(getHighlightedHeaderText(reopened.container)).toBe('Created At');
      expect(getRenderedDeviceNames(reopened.container)).toEqual(['iPhone 17', 'Pixel 10', 'Galaxy S25']);
    });
  });

  it('falls back cleanly to Model Name asc when localStorage is cleared or empty', () => {
    window.localStorage.clear();
    const { container } = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    expect(getHighlightedHeaderText(container)).toBe('Model Name');
    expect(getRenderedDeviceNames(container)).toEqual(['Galaxy S25', 'iPhone 17', 'Pixel 10']);
  });

  it.each([
    ['invalid field & order', JSON.stringify({ sortField: 'hack', sortOrder: 'x' })],
    ['malformed JSON', '{not-valid-json'],
    ['JSON null', 'null'],
    ['valid field with bad order', JSON.stringify({ sortField: 'brand', sortOrder: 'up' })],
  ])('falls back to Model Name asc without crashing for corrupt stored value (%s)', (_label, rawValue) => {
    window.localStorage.setItem(STORAGE_KEY, rawValue);
    const { container } = render(
      <DevicesManager initialDevices={SAMPLE_DEVICES} initialBrands={['Apple', 'Google', 'Samsung']} />
    );

    expect(getHighlightedHeaderText(container)).toBe('Model Name');
    expect(getRenderedDeviceNames(container)).toEqual(['Galaxy S25', 'iPhone 17', 'Pixel 10']);
  });

  it('resets pagination to page 1 on sort and handles localStorage write errors gracefully', async () => {
    const manyDevices = Array.from({ length: 15 }, (_, idx) => ({
      id: `phone-${String(idx + 1).padStart(2, '0')}`,
      name: `Phone ${String(idx + 1).padStart(2, '0')}`,
      brand: idx % 2 === 0 ? 'Alpha' : 'Zeta',
      price: `$${500 + idx * 10}`,
      status: 'published',
      createdAt: `2026-01-${String(idx + 1).padStart(2, '0')}T10:00:00.000Z`,
      specs: {},
    }));
    getDevicesMock.mockResolvedValue(manyDevices);

    const { container } = render(
      <DevicesManager initialDevices={manyDevices} initialBrands={['Alpha', 'Zeta']} />
    );

    // Move to page 2 (12 per page -> 3 items on page 2)
    const nextButton = screen.getByRole('button', { name: /next/i });
    fireEvent.click(nextButton);
    expect(getRenderedDeviceNames(container)).toHaveLength(3);

    // Simulate storage throwing on setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    // Clicking Brand should still sort and reset back to page 1 (12 items)
    fireEvent.click(screen.getByText('Brand'));
    await waitFor(() => {
      expect(getDevicesMock).toHaveBeenCalled();
      expect(getRenderedDeviceNames(container)).toHaveLength(12);
      expect(getHighlightedHeaderText(container)).toBe('Brand');
    });
  });
});
