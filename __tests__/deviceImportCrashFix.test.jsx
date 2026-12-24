import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  prepareDeviceSpecsForSave,
  normalizeDeviceSpecsForDisplay,
} from '@/lib/devices/spec-normalizer';
import SpecCard, { SpecRow } from '@/app/(main)/phones/[brandSlug]/[deviceSlug]/_components/tabs/SpecCard';

const { createDeviceMock, updateDeviceMock } = vi.hoisted(() => ({
  createDeviceMock: vi.fn(async () => ({ success: true, id: 'iphone-16' })),
  updateDeviceMock: vi.fn(async () => ({ success: true })),
}));

vi.mock('@/lib/prisma', () => ({
  default: {},
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/actions/devices', () => ({
  createDevice: createDeviceMock,
  updateDevice: updateDeviceMock,
}));

vi.mock('@/actions/ai/devices', () => ({
  generateDeviceData: vi.fn(async () => ({ success: false })),
  generateDeviceSEO: vi.fn(async () => ({ success: false })),
}));

vi.mock('@/app/dashboard/phones/_components/editor/DeviceEditorHeader', () => ({
  default: ({ onSave, onTriggerImport }) => (
    <div>
      <button type="button" onClick={onTriggerImport}>Import JSON</button>
      <button type="button" onClick={() => onSave('draft')}>Save Draft</button>
    </div>
  ),
}));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceBasicInfo', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceOverviewEditor', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceQuickSpecs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceDetailedSpecs', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceRatingBars', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceSeo', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceEditorSidebar', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DevicePreview', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceLeaveModal', () => ({ default: () => null }));
vi.mock('@/app/dashboard/phones/_components/editor/DeviceSpecValidatorModal', () => ({ default: () => null }));

import DeviceEditor from '@/app/dashboard/phones/_components/editor/DeviceEditor';

describe('Import crash fix (poisoned specs.specs & object React children)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Fix 2: prepareDeviceSpecsForSave strips poisoned specs.specs, detailedSpecs, and object sub-values while keeping real specs', () => {
    const poisoned = {
      os: 'iOS 18',
      ram: '8GB',
      seo: { metaTitle: 'iPhone 16', metaDescription: 'Desc', keywords: 'iphone' },
      images: ['https://cdn.example.com/1.webp', '', '', ''],
      imageAlts: ['iPhone 16 front', '', '', ''],
      quickSpecs: {
        chipset: 'Apple A18',
        display: '6.1-inch OLED',
        camera: '48MP + 12MP',
        battery: '3561 mAh',
      },
      hardware: {
        chipset: 'Apple A18',
        ram: '8GB',
        nestedBadObj: { broken: true },
      },
      display: [
        { slug: 'size', label: 'Size', value: '6.1 inches' },
        { slug: 'bad-arr-obj', label: 'Bad', value: { nested: 'boom' } },
      ],
      // Poisoned wrapper groups from the old importer bug:
      specs: {
        os: 'iOS 18',
        seo: { metaTitle: 'iPhone 16', metaDescription: 'Desc', keywords: 'iphone' },
        audio: { speakers: 'Stereo' },
        images: ['https://cdn.example.com/1.webp'],
      },
      detailedSpecs: {
        camera: { main: '48MP' },
      },
    };

    const cleaned = prepareDeviceSpecsForSave(poisoned);

    expect(cleaned.specs).toBeUndefined();
    expect(cleaned.detailedSpecs).toBeUndefined();
    expect(cleaned.detailedspecs).toBeUndefined();
    expect(cleaned['detailed-specs']).toBeUndefined();

    // Valid groups and primitive values survive cleanly
    expect(cleaned.hardware).toEqual({ chipset: 'Apple A18', ram: '8GB' });
    expect(cleaned.display).toEqual({ size: '6.1 inches' });
    expect(cleaned.quickSpecs.chipset).toBe('Apple A18');
    expect(cleaned.seo).toEqual(poisoned.seo);
    expect(cleaned.imageAlts).toEqual(poisoned.imageAlts);
  });

  it('Fix 3: normalizeDeviceSpecsForDisplay skips poisoned specs groups and non-primitive values', () => {
    const poisonedDbRecord = {
      specs: {
        seo: { metaTitle: 'Crash', metaDescription: 'Boom' },
        os: 'Android 15',
      },
      detailedSpecs: {
        nested: { x: 1 },
      },
      hardware: {
        chipset: 'Snapdragon 8 Elite',
        badObject: { keywords: 'a', metaTitle: 'b' },
      },
      display: [
        { slug: 'size', label: 'Size', value: '6.82 inches' },
        { slug: 'obj', label: 'Obj', value: { a: 1 } },
      ],
    };

    const groups = normalizeDeviceSpecsForDisplay(poisonedDbRecord);
    const groupKeys = groups.map((g) => g.groupKey);

    expect(groupKeys).not.toContain('specs');
    expect(groupKeys).not.toContain('detailedSpecs');
    expect(groupKeys).toEqual(['hardware', 'display']);
    expect(groups[0].specs).toEqual([{ slug: 'chipset', label: 'Chipset', value: 'Snapdragon 8 Elite' }]);
    expect(groups[1].specs).toEqual([{ slug: 'size', label: 'Size', value: '6.82 inches' }]);
  });

  it('Fix 3: SpecRow and SpecCard render null for object values instead of throwing React child error', () => {
    const { container } = render(
      <SpecCard
        title="Hardware"
        specs={[
          { label: 'Chipset', value: 'Apple A18' },
          { label: 'Poisoned SEO', value: { metaTitle: 'Boom', keywords: 'bad' } },
          { label: 'NFC', value: true },
        ]}
      />
    );

    expect(screen.getByText('Chipset')).toBeInTheDocument();
    expect(screen.getByText('Apple A18')).toBeInTheDocument();
    expect(screen.getByText('NFC')).toBeInTheDocument();
    expect(screen.queryByText('Poisoned SEO')).not.toBeInTheDocument();
    expect(container).toBeTruthy();

    const { container: rowOnly } = render(<SpecRow label="Obj" value={{ a: 1 }} />);
    expect(rowOnly.innerHTML).toBe('');
  });

  it('Fix 1: DeviceEditor handleImportJson excludes specs, quickSpecs, and detailedSpecs from root fallback loop', async () => {
    const exportedJson = {
      name: 'iPhone 16',
      brand: 'Apple',
      price: '$799',
      status: 'draft',
      images: ['https://r2.example.com/iphone-16.webp', '', '', ''],
      imageAlts: ['iPhone 16 Front View', '', '', ''],
      seo: { metaTitle: 'iPhone 16 Specs', metaDescription: 'Full specs', keywords: 'iphone 16' },
      quickSpecs: { chipset: 'Apple A18', battery: '3561 mAh' },
      detailedSpecs: {
        audio: { speakers: 'Stereo speakers' },
      },
      specs: {
        hardware: { chipset: 'Apple A18', ram: '8GB' },
        camera: { 'main-lens': '48MP f/1.6' },
      },
    };

    const { container } = render(<DeviceEditor />);
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();

    const file = new File([JSON.stringify(exportedJson)], 'iphone-16-specs.json', {
      type: 'application/json',
    });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/Successfully imported device/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save Draft' }));

    await waitFor(() => {
      expect(createDeviceMock).toHaveBeenCalledTimes(1);
    });

    const savedPayload = createDeviceMock.mock.calls[0][0];
    expect(savedPayload.specs.specs).toBeUndefined();
    expect(savedPayload.specs.detailedSpecs).toBeUndefined();
    expect(savedPayload.specs.hardware).toEqual({ chipset: 'Apple A18', ram: '8GB' });
    expect(savedPayload.specs.audio).toEqual({ speakers: 'Stereo speakers' });
    expect(savedPayload.specs.quickSpecs.chipset).toBe('Apple A18');
    expect(savedPayload.specs.quickSpecs.battery).toBe('3561 mAh');
  });
});
