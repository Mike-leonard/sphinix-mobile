import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({
  default: {},
}));

import { formatDevice } from '@/queries/devices';
import { prepareDeviceSpecsForSave, getDeviceQuickSpecs } from '@/lib/devices/spec-normalizer';
import DeviceQuickSpecs from '@/app/dashboard/phones/_components/editor/DeviceQuickSpecs';
import MainImageView from '@/app/(main)/phones/[brandSlug]/[deviceSlug]/_components/gallery/MainImageView';
import GalleryThumbnails from '@/app/(main)/phones/[brandSlug]/[deviceSlug]/_components/gallery/GalleryThumbnails';

describe('Device Alt Text & Quick Specs Persistence', () => {
  describe('1. Alt text persistence (formatDevice -> editor -> re-save -> public gallery)', () => {
    it('restores imageAlts and quickSpecs from specs JSON in formatDevice()', () => {
      const rawDbRow = {
        id: 'galaxy-s26-ultra',
        name: 'Galaxy S26 Ultra',
        brandName: 'Samsung',
        price: '$1,299',
        status: 'DRAFT',
        specs: {
          images: [
            'https://pub-test.r2.dev/front.jpg',
            'https://pub-test.r2.dev/back.jpg',
            'https://pub-test.r2.dev/cam.jpg',
            'https://pub-test.r2.dev/side.jpg',
          ],
          imageAlts: [
            'Galaxy S26 Ultra Titanium Front',
            'Galaxy S26 Ultra Quad Camera Back',
            'Galaxy S26 Ultra 200MP Lens Close-up',
            'Galaxy S26 Ultra Slim Side Profile',
          ],
          quickSpecs: {
            chipset: 'Snapdragon 8 Elite Gen 2',
            display: '6.9" Dynamic LTPO AMOLED 2X',
            screen: '6.9" Dynamic LTPO AMOLED 2X',
          },
        },
      };

      const formatted = formatDevice(rawDbRow);

      expect(formatted.imageAlts).toEqual([
        'Galaxy S26 Ultra Titanium Front',
        'Galaxy S26 Ultra Quad Camera Back',
        'Galaxy S26 Ultra 200MP Lens Close-up',
        'Galaxy S26 Ultra Slim Side Profile',
      ]);
      expect(formatted.quickSpecs).toEqual({
        chipset: 'Snapdragon 8 Elite Gen 2',
        display: '6.9" Dynamic LTPO AMOLED 2X',
        screen: '6.9" Dynamic LTPO AMOLED 2X',
      });
    });

    it('renders saved imageAlts on public MainImageView and GalleryThumbnails', () => {
      const device = formatDevice({
        id: 'pixel-10',
        name: 'Pixel 10',
        brandName: 'Google',
        status: 'PUBLISHED',
        specs: {
          images: ['https://pub-test.r2.dev/1.jpg', 'https://pub-test.r2.dev/2.jpg', '', ''],
          imageAlts: ['Pixel 10 Front Display View', 'Pixel 10 Camera Bar Rear', '', ''],
        },
      });

      render(
        <MainImageView
          device={device}
          activeIndex={0}
          handlePrevious={() => {}}
          handleNext={() => {}}
        />
      );
      expect(screen.getByAltText('Pixel 10 Front Display View')).toBeInTheDocument();

      render(
        <GalleryThumbnails
          device={device}
          activeIndex={0}
          setActiveIndex={() => {}}
        />
      );
      expect(screen.getByAltText('Pixel 10 Front Display View Thumbnail')).toBeInTheDocument();
      expect(screen.getByAltText('Pixel 10 Camera Bar Rear Thumbnail')).toBeInTheDocument();
    });

    it('preserves imageAlts through prepareDeviceSpecsForSave across repeated saves', () => {
      const initial = {
        images: ['https://example.com/a.jpg', '', '', ''],
        imageAlts: ['Front alt', 'Back alt', 'Cam alt', 'Side alt'],
      };

      const firstSave = prepareDeviceSpecsForSave(initial);
      expect(firstSave.imageAlts).toEqual(['Front alt', 'Back alt', 'Cam alt', 'Side alt']);

      const reopened = formatDevice({ id: 'd1', name: 'D1', brandName: 'B', specs: firstSave });
      const secondSave = prepareDeviceSpecsForSave({ ...reopened.specs, imageAlts: reopened.imageAlts });
      expect(secondSave.imageAlts).toEqual(['Front alt', 'Back alt', 'Cam alt', 'Side alt']);
    });
  });

  describe('2. Quick specs persistence without clobbering detailed spec groups', () => {
    it('preserves typed quick specs over derived detailed specs (e.g. chipset vs CPU cores)', () => {
      const rawSpecs = {
        hardware: {
          cpu: 'Octa-core (2x4.32 GHz + 6x3.53 GHz)',
          'ram-memory': '12GB',
        },
        display: {
          'screen-size': '6.8 inches',
          'refresh-rate': '120Hz',
        },
        camera: {
          'main-lens': '200MP',
          ultrawide: '50MP',
        },
        battery: {
          capacity: '5000 mAh',
          charging: '45W',
        },
        quickSpecs: {
          chipset: 'Snapdragon 8 Elite',
          display: '6.8" LTPO AMOLED 120Hz',
          camera: '200MP + 50MP + 50MP',
          battery: '5000 mAh, 45W Fast Charge',
          storage: '256GB / 512GB / 1TB',
          ram: '12GB / 16GB',
          os: 'Android 16',
        },
      };

      const saved = prepareDeviceSpecsForSave(rawSpecs);

      // Explicit quick specs win over derived values
      expect(saved.quickSpecs.chipset).toBe('Snapdragon 8 Elite');
      expect(saved.quickSpecs.display).toBe('6.8" LTPO AMOLED 120Hz');
      expect(saved.quickSpecs.screen).toBe('6.8" LTPO AMOLED 120Hz');
      expect(saved.quickSpecs.camera).toBe('200MP + 50MP + 50MP');
      expect(saved.quickSpecs.battery).toBe('5000 mAh, 45W Fast Charge');
      expect(saved.quickSpecs.storage).toBe('256GB / 512GB / 1TB');
      expect(saved.quickSpecs.ram).toBe('12GB / 16GB');
      expect(saved.quickSpecs.os).toBe('Android 16');

      // Detailed spec group objects remain 100% intact (never clobbered by strings)
      expect(saved.display).toEqual({ 'screen-size': '6.8 inches', 'refresh-rate': '120Hz' });
      expect(saved.camera).toEqual({ 'main-lens': '200MP', ultrawide: '50MP' });
      expect(saved.battery).toEqual({ capacity: '5000 mAh', charging: '45W' });

      // Re-saving untouched preserves everything identically
      const secondSave = prepareDeviceSpecsForSave(saved);
      expect(secondSave.quickSpecs).toEqual(saved.quickSpecs);
      expect(secondSave.camera).toEqual(saved.camera);
      expect(secondSave.display).toEqual(saved.display);
      expect(secondSave.battery).toEqual(saved.battery);
    });

    it('preserves legacy top-level quick-spec string primitives when quickSpecs is absent', () => {
      const legacy = {
        chipset: 'Apple A19 Pro',
        screen: '6.9" Super Retina XDR',
        camera: '48MP Triple',
        battery: '4685 mAh',
        storage: '256GB - 1TB',
        ram: '12GB',
        os: 'iOS 19',
      };

      const saved = prepareDeviceSpecsForSave(legacy);
      expect(saved.quickSpecs).toEqual({
        chipset: 'Apple A19 Pro',
        display: '6.9" Super Retina XDR',
        screen: '6.9" Super Retina XDR',
        camera: '48MP Triple',
        battery: '4685 mAh',
        storage: '256GB - 1TB',
        ram: '12GB',
        os: 'iOS 19',
      });
    });

    it('ignores empty top-level strings in getDeviceQuickSpecs so quickSpecs and detailed fallbacks work', () => {
      const specs = {
        chipset: '',
        screen: '',
        quickSpecs: {
          chipset: 'Dimensity 9500',
          display: '6.78" AMOLED',
        },
        battery: { capacity: '6000 mAh' },
      };

      const quick = getDeviceQuickSpecs(specs);
      expect(quick.chipset).toBe('Dimensity 9500');
      expect(quick.display).toBe('6.78" AMOLED');
      expect(quick.screen).toBe('6.78" AMOLED');
      expect(quick.battery).toBe('6000 mAh');
    });

    it('displays saved quickSpecs in DeviceQuickSpecs editor even when detailed group objects share the same slug', () => {
      const attrs = [
        { id: '1', name: 'Chipset', slug: 'chipset', groupIds: ['Quick Specifications'] },
        { id: '2', name: 'Display', slug: 'display', groupIds: ['Quick Specifications'] },
        { id: '3', name: 'Camera', slug: 'camera', groupIds: ['Quick Specifications'] },
        { id: '4', name: 'Battery', slug: 'battery', groupIds: ['Quick Specifications'] },
      ];
      const specs = {
        display: { 'screen-size': '6.8 in' },
        camera: { 'main-lens': '200MP' },
        battery: { capacity: '5000 mAh' },
        quickSpecs: {
          chipset: 'Snapdragon 8 Elite',
          display: '6.8" AMOLED 120Hz',
          camera: '200MP Quad',
          battery: '5000 mAh, 45W',
        },
      };

      const onChange = vi.fn();
      render(<DeviceQuickSpecs specs={specs} allAttributes={attrs} onChange={onChange} />);

      expect(screen.getByDisplayValue('Snapdragon 8 Elite')).toBeInTheDocument();
      expect(screen.getByDisplayValue('6.8" AMOLED 120Hz')).toBeInTheDocument();
      expect(screen.getByDisplayValue('200MP Quad')).toBeInTheDocument();
      expect(screen.getByDisplayValue('5000 mAh, 45W')).toBeInTheDocument();

      fireEvent.change(screen.getByDisplayValue('200MP Quad'), { target: { value: '200MP + 50MP' } });
      expect(onChange).toHaveBeenCalledWith('camera', '200MP + 50MP');
    });
  });
});
