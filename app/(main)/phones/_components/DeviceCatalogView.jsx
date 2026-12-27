'use client';

import React, { useState, useEffect } from 'react';
import SortingControl from './SortingControl';
import DeviceGrid from './DeviceGrid';

const VIEW_MODE_STORAGE_KEY = 'sphinix:device-view-mode';

export default function DeviceCatalogView({
  devices = [],
  initialViewMode = 'grid',
  selectedBrand = 'All',
  BRANDS = [],
  filtersData = [],
  deviceCardSpecLimit = 3,
  freq = 6
}) {
  const [viewMode, setViewMode] = useState(initialViewMode);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'list' || saved === 'grid') {
        setViewMode(saved);
      }
    } catch {}
  }, []);

  const handleViewModeToggle = (newMode) => {
    const safeMode = newMode === 'list' ? 'list' : 'grid';
    if (safeMode === viewMode) return;
    setViewMode(safeMode);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, safeMode);
    } catch {}
  };

  return (
    <>
      {/* Controls Bar */}
      <SortingControl
        selectedBrand={selectedBrand}
        BRANDS={BRANDS}
        filters={filtersData}
        viewMode={viewMode}
        onViewModeToggle={handleViewModeToggle}
        isPending={false}
      />

      {/* Products Grid or List */}
      <DeviceGrid
        currentProducts={devices}
        viewMode={viewMode}
        deviceCardSpecLimit={deviceCardSpecLimit}
        freq={freq}
      />
    </>
  );
}
