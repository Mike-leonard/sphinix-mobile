import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AppearanceForm from '@/app/dashboard/settings/appearance/_components/AppearanceForm';
import * as settingsActions from '@/actions/settings';
import { defaultSettings } from '@/config/default-settings';

vi.mock('@/actions/settings', () => ({
  updateSettings: vi.fn(),
}));

const mockInitialSettings = {
  appearance: {
    theme: 'system',
    primaryColor: '#8b5cf6',
    home: {
      deviceLimit: 4,
      blogLimit: 5,
      deviceCardSpecLimit: 4,
      deviceSortOrder: 'newest',
    },
    phones: {
      deviceLimit: 12,
      deviceCardSpecLimit: 3,
    },
    blogs: {
      blogLimit: 6,
    },
  },
};

describe('AppearanceForm — Home Page Layout Limits sort order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defaults home deviceSortOrder to newest in defaultSettings', () => {
    expect(defaultSettings.appearance.home.deviceSortOrder).toBe('newest');
  });

  it('renders Devices Sort Order dropdown defaulting to Descending (Newest First) and saves Ascending (Oldest First)', async () => {
    vi.spyOn(settingsActions, 'updateSettings').mockResolvedValue({ success: true });

    render(<AppearanceForm initialSettings={mockInitialSettings} />);

    const sortSelect = screen.getByLabelText(/Devices Sort Order/i);
    expect(sortSelect).toBeInTheDocument();
    expect(sortSelect).toHaveValue('newest');

    fireEvent.change(sortSelect, { target: { value: 'oldest' } });
    expect(sortSelect).toHaveValue('oldest');

    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(settingsActions.updateSettings).toHaveBeenCalledTimes(1);
      const payload = settingsActions.updateSettings.mock.calls[0][0];
      expect(payload.appearance.home.deviceSortOrder).toBe('oldest');
    });
  });

  it('falls back to newest when deviceSortOrder is missing in older saved settings', () => {
    const legacySettings = {
      appearance: {
        ...mockInitialSettings.appearance,
        home: { deviceLimit: 4, blogLimit: 5, deviceCardSpecLimit: 4 },
      },
    };

    render(<AppearanceForm initialSettings={legacySettings} />);
    expect(screen.getByLabelText(/Devices Sort Order/i)).toHaveValue('newest');
  });
});
