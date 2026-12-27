import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { createDeviceMock, updateDeviceMock } = vi.hoisted(() => ({
  createDeviceMock: vi.fn(async () => ({ success: true, id: 'galaxy-s26-ultra' })),
  updateDeviceMock: vi.fn(async () => ({ success: true })),
}));

vi.mock('@/lib/prisma', () => ({ default: {} }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/actions/devices', () => ({
  createDevice: createDeviceMock,
  updateDevice: updateDeviceMock,
}));

vi.mock('@/actions/ai', () => ({
  generateDeviceData: vi.fn(async () => ({ success: false })),
}));

vi.mock('@/app/dashboard/phones/_components/editor/DeviceGalleryInputs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceAffiliateInputs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceQuickSpecs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceDetailedSpecs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceOverviewEditor', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceExpertRatings', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceEditorSidebar', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceSpecValidatorModal', () => ({ default: () => null }));
vi.mock('@/app/dashboard/blogs/_components/editor/LeaveConfirmationModal', () => ({ default: () => null }));

import DeviceEditor from '@/app/dashboard/phones/_components/editor/DeviceEditor';
import HeroCarousel from '@/app/(main)/_components/HeroCarousel';

describe('Flagship device badge — DeviceEditor, Import/Export & HeroCarousel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders three-column badges (New Release, Top Rated, Flagship) with Flagship defaulting to false', () => {
    const { container } = render(<DeviceEditor brands={['Samsung', 'Apple']} />);

    expect(screen.getByText('New Release')).toBeInTheDocument();
    expect(screen.getByText('Top Rated')).toBeInTheDocument();
    expect(screen.getByText('Flagship')).toBeInTheDocument();
    expect(screen.getByText('Show in flagship carousel/section')).toBeInTheDocument();

    const newCheckbox = container.querySelector('input[name="isNew"]');
    const topRatedCheckbox = container.querySelector('input[name="isTopRated"]');
    const flagshipCheckbox = container.querySelector('input[name="isFlagship"]');

    expect(newCheckbox).toBeChecked();
    expect(topRatedCheckbox).not.toBeChecked();
    expect(flagshipCheckbox).not.toBeChecked();
  });

  it('saves toggled Flagship badge and preserves checked state on reopen (while legacy devices default false)', async () => {
    const existingDevice = {
      id: 'galaxy-s26-ultra',
      name: 'Galaxy S26 Ultra',
      brand: 'Samsung',
      price: '1299',
      isNew: false,
      isTopRated: true,
      status: 'published',
      specs: {},
    };

    // Reopening existing device without isFlagship defaults to false
    const { container, unmount } = render(
      <DeviceEditor initialDevice={existingDevice} brands={['Samsung']} />
    );

    const flagshipCheckbox = container.querySelector('input[name="isFlagship"]');
    expect(flagshipCheckbox).not.toBeChecked();

    // Toggle Flagship ON and save
    fireEvent.click(flagshipCheckbox);
    expect(flagshipCheckbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /Publish/i }));

    await waitFor(() => {
      expect(updateDeviceMock).toHaveBeenCalledTimes(1);
    });

    const [savedId, savedPayload] = updateDeviceMock.mock.calls[0];
    expect(savedId).toBe('galaxy-s26-ultra');
    expect(savedPayload.isFlagship).toBe(true);
    expect(savedPayload.isTopRated).toBe(true);
    expect(savedPayload.isNew).toBe(false);

    unmount();

    // Reopen editor with saved payload -> Flagship stays checked
    const { container: reopenedContainer } = render(
      <DeviceEditor initialDevice={savedPayload} brands={['Samsung']} />
    );
    expect(reopenedContainer.querySelector('input[name="isFlagship"]')).toBeChecked();
  });

  it('preserves isFlagship across Export JSON and Import JSON without leaking into specs', async () => {
    let capturedBlobText = '';
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const originalBlob = globalThis.Blob;

    class MockBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.type = opts?.type;
        capturedBlobText = parts.join('');
      }
    }
    globalThis.Blob = MockBlob;
    URL.createObjectURL = vi.fn(() => 'blob:mock-export');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => true);

    try {
      const { container } = render(
        <DeviceEditor
          initialDevice={{
            id: 'pixel-10-pro',
            name: 'Pixel 10 Pro',
            brand: 'Google',
            price: '999',
            isNew: true,
            isTopRated: false,
            isFlagship: true,
            status: 'draft',
            specs: {},
          }}
          brands={['Google']}
        />
      );

      // Export JSON -> verify isFlagship: true is included
      fireEvent.click(screen.getByRole('button', { name: /Export JSON/i }));
      expect(capturedBlobText).toBeTruthy();
      const exported = JSON.parse(capturedBlobText);
      expect(exported.isFlagship).toBe(true);

      // Import JSON with isFlagship: false -> toggle updates to unchecked
      const fileInput = container.querySelector('input[type="file"]');
      const falseFile = new File(
        [JSON.stringify({ ...exported, isFlagship: false })],
        'pixel-10-pro-off.json',
        { type: 'application/json' }
      );
      fireEvent.change(fileInput, { target: { files: [falseFile] } });

      await waitFor(() => {
        expect(container.querySelector('input[name="isFlagship"]')).not.toBeChecked();
      });

      // Import JSON with isFlagship: true -> toggle updates to checked & does not pollute specs
      const trueFile = new File(
        [JSON.stringify({ ...exported, isFlagship: true })],
        'pixel-10-pro-on.json',
        { type: 'application/json' }
      );
      fireEvent.change(fileInput, { target: { files: [trueFile] } });

      await waitFor(() => {
        expect(container.querySelector('input[name="isFlagship"]')).toBeChecked();
      });

      fireEvent.click(screen.getByRole('button', { name: /Save Draft/i }));
      await waitFor(() => {
        expect(updateDeviceMock).toHaveBeenCalledTimes(1);
      });

      const [, importedSavedPayload] = updateDeviceMock.mock.calls[0];
      expect(importedSavedPayload.isFlagship).toBe(true);
      expect(importedSavedPayload.specs.isFlagship).toBeUndefined();
    } finally {
      clickSpy.mockRestore();
      confirmSpy.mockRestore();
      globalThis.Blob = originalBlob;
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  it('shows marked flagship device in HeroCarousel and removes it when unmarked', () => {
    const flagshipPhone = {
      id: 'oneplus-15-pro',
      name: 'OnePlus 15 Pro',
      brand: 'OnePlus',
      price: '999',
      isNew: false,
      isTopRated: true,
      isFlagship: true,
      images: ['https://cdn.example.com/oneplus-15-pro.webp'],
      specs: { description: 'Ultra flagship performance.' },
    };

    const { rerender } = render(<HeroCarousel initialDevices={[flagshipPhone]} />);
    expect(screen.getByRole('heading', { name: 'OnePlus 15 Pro' })).toBeInTheDocument();
    expect(screen.getByText('FLAGSHIP SMARTPHONE')).toBeInTheDocument();

    // Unmarked -> no longer passed to HeroCarousel
    rerender(<HeroCarousel initialDevices={[]} />);
    expect(screen.queryByRole('heading', { name: 'OnePlus 15 Pro' })).not.toBeInTheDocument();
  });
});
