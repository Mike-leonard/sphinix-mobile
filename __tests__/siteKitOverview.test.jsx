import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  computeDateRange,
  computeMetricDelta,
  normalizeBreakdownRows,
  buildCsvContent,
  formatDuration,
} from '@/lib/analytics/metrics-helpers';

const {
  verifySessionMock,
  getGoogleApiClientsMock,
  getSettingsMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  verifySessionMock: vi.fn(),
  getGoogleApiClientsMock: vi.fn(),
  getSettingsMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }) => <a href={href} {...props}>{children}</a>,
}));

vi.mock('@/actions/auth', () => ({
  verifySession: verifySessionMock,
}));

vi.mock('@/actions/settings', () => ({
  getSettings: getSettingsMock,
}));

vi.mock('@/lib/analytics/google-clients', () => ({
  getGoogleApiClients: getGoogleApiClientsMock,
}));

// Lightweight Recharts mock for jsdom
vi.mock('recharts', () => {
  const Stub = ({ children }) => <div data-testid="recharts-stub">{children}</div>;
  return {
    ResponsiveContainer: Stub,
    LineChart: Stub,
    Line: Stub,
    PieChart: Stub,
    Pie: Stub,
    Cell: Stub,
    BarChart: Stub,
    Bar: Stub,
    XAxis: Stub,
    YAxis: Stub,
    CartesianGrid: Stub,
    Tooltip: Stub,
    Legend: Stub,
  };
});

import { getGoogleMetrics, refreshGoogleMetrics } from '@/actions/analytics';
import SiteKitDashboard from '@/app/dashboard/_components/SiteKitDashboard';
import SiteKitDeltaBadge from '@/app/dashboard/_components/SiteKitDeltaBadge';
import PublishTrendsChart from '@/app/dashboard/_components/PublishTrendsChart';

function makeLiveMetricsFixture(overrides = {}) {
  return {
    ok: true,
    setupRequired: false,
    error: null,
    meta: {
      days: 28,
      startDate: '2026-11-24',
      endDate: '2026-12-21',
      previousStartDate: '2026-10-27',
      previousEndDate: '2026-11-23',
      timeZone: 'Asia/Dhaka',
      lastUpdated: '2026-12-21T09:00:00.000Z',
      ga4PropertyId: '433245053',
      ga4Url: 'https://analytics.google.com/analytics/web/#/p433245053/reports/intelligenthome',
      searchConsoleUrl: 'https://sphinix.xyz/',
      gscUrl: 'https://search.google.com/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fsphinix.xyz%2F',
    },
    ga4: {
      ok: true,
      error: null,
      data: {
        timeZone: 'Asia/Dhaka',
        totals: {
          activeUsers: 141,
          sessions: 145,
          engagedSessions: 6,
          engagementRate: 6 / 145,
          averageSessionDuration: 55.9,
          screenPageViews: 155,
        },
        previousTotals: {
          activeUsers: 93,
          sessions: 99,
          engagedSessions: 9,
          engagementRate: 9 / 99,
          averageSessionDuration: 45,
          screenPageViews: 100,
        },
        deltas: {
          activeUsers: computeMetricDelta(141, 93),
          sessions: computeMetricDelta(145, 99),
          engagedSessions: computeMetricDelta(6, 9),
          engagementRate: computeMetricDelta((6 / 145) * 100, (9 / 99) * 100, { unit: '%' }),
          averageSessionDuration: computeMetricDelta(55.9, 45, { unit: 's', decimals: 0 }),
          screenPageViews: computeMetricDelta(155, 100),
        },
        visitorsTrend: [
          { isoDate: '2026-12-20', date: 'Dec 20', users: 12, sessions: 14, pageViews: 18 },
          { isoDate: '2026-12-21', date: 'Dec 21', users: 9, sessions: 10, pageViews: 15 },
        ],
        breakdowns: {
          channels: normalizeBreakdownRows([
            { name: 'Direct', sessions: 136, users: 136 },
            { name: 'Referral', sessions: 5, users: 2 },
            { name: 'Unassigned', sessions: 4, users: 4 },
          ]),
          locations: normalizeBreakdownRows([
            { name: 'United States', sessions: 90, users: 88 },
            { name: 'Bangladesh', sessions: 55, users: 53 },
          ]),
          devices: normalizeBreakdownRows([
            { name: 'desktop', sessions: 110, users: 106 },
            { name: 'mobile', sessions: 35, users: 35 },
          ]),
        },
        topPages: [
          {
            path: '/phones/samsung/samsung-galaxy-s26-ultra',
            title: 'Samsung Galaxy S26 Ultra Specs',
            pageviews: 57,
            users: 56,
            sessions: 56,
            engagementRate: 0.071,
            engagementRateFormatted: '7.1%',
            averageSessionDuration: 42,
            sessionDurationFormatted: '42s',
          },
        ],
      },
    },
    gsc: {
      ok: true,
      error: null,
      data: {
        totals: { clicks: 0, impressions: 149, ctr: 0, position: 19.4 },
        previousTotals: { clicks: 2, impressions: 120, ctr: 0.016, position: 22.0 },
        deltas: {
          clicks: computeMetricDelta(0, 2),
          impressions: computeMetricDelta(149, 120),
          ctr: computeMetricDelta(0, 1.6, { unit: '%' }),
          position: computeMetricDelta(19.4, 22.0, { lowerIsBetter: true, unit: 'pos', decimals: 1 }),
        },
        searchTrend: [
          {
            isoDate: '2026-12-20',
            date: 'Dec 20',
            previousIsoDate: '2026-11-22',
            clicks: 0,
            previousClicks: 1,
            impressions: 12,
            previousImpressions: 8,
            ctr: 0,
            position: 19.4,
            previousPosition: 22.0,
          },
        ],
        topQueries: [
          {
            query: 'galaxy s26 ultra vs iphone 18 pro max',
            clicks: 0,
            impressions: 42,
            ctr: 0,
            ctrFormatted: '0.0%',
            position: 19.4,
          },
        ],
        topPages: [
          {
            page: 'https://sphinix.xyz/compare/iphone-18-pro-max-vs-samsung-galaxy-s26-ultra',
            path: '/compare/iphone-18-pro-max-vs-samsung-galaxy-s26-ultra',
            clicks: 0,
            impressions: 134,
            ctr: 0,
            ctrFormatted: '0.0%',
            position: 19.4,
          },
        ],
      },
    },
    ...overrides,
  };
}

describe('P0 Truthful Analytics Math & Formatting', () => {
  it('computes accurate period-over-period percentage changes and edge cases', () => {
    // Normal positive change: (141 - 93) / 93 = +51.6%
    const up = computeMetricDelta(141, 93);
    expect(up.percent).toBe(51.6);
    expect(up.absDelta).toBe(48);
    expect(up.isPositive).toBe(true);
    expect(up.label).toBe('+51.6%');

    // prev = 0, cur > 0 => "New (no baseline)", never misleading +100%
    const noBase = computeMetricDelta(25, 0);
    expect(noBase.percent).toBeNull();
    expect(noBase.status).toBe('no_baseline');
    expect(noBase.label).toMatch(/no baseline/i);

    // cur = 0, prev > 0 => -100% (never -16.7%)
    const dropToZero = computeMetricDelta(0, 6);
    expect(dropToZero.percent).toBe(-100);
    expect(dropToZero.isPositive).toBe(false);
    expect(dropToZero.label).toBe('-100%');

    // cur = 0, prev = 0 => flat 0%
    const bothZero = computeMetricDelta(0, 0);
    expect(bothZero.percent).toBeNull();
    expect(bothZero.isPositive).toBeNull();
  });

  it('treats Search Console position drop as improvement (green) and rise as regression (red)', () => {
    // Dropped from #22.0 to #19.4 => improved (green)
    const improved = computeMetricDelta(19.4, 22.0, { lowerIsBetter: true, unit: 'pos', decimals: 1 });
    expect(improved.isPositive).toBe(true);
    expect(improved.absDelta).toBe(-2.6);

    const { container: goodContainer } = render(<SiteKitDeltaBadge delta={improved} />);
    expect(goodContainer.innerHTML).toContain('text-emerald-700');

    // Rose from #17.7 to #19.4 (+9.6%) => worsened (red)
    const worsened = computeMetricDelta(19.4, 17.7, { lowerIsBetter: true, unit: 'pos', decimals: 1 });
    expect(worsened.isPositive).toBe(false);
    expect(worsened.absDelta).toBe(1.7);

    const { container: badContainer } = render(<SiteKitDeltaBadge delta={worsened} />);
    expect(badContainer.innerHTML).toContain('text-rose-700');
  });

  it('normalizes GA4 channel breakdown so session counts sum exactly to total sessions', () => {
    const res = normalizeBreakdownRows([
      { name: 'Direct', sessions: 136, users: 136 },
      { name: 'Referral', sessions: 5, users: 2 },
      { name: 'Unassigned', sessions: 4, users: 4 },
    ]);
    expect(res.totalSessions).toBe(145);
    expect(res.items.reduce((s, r) => s + r.sessions, 0)).toBe(145);
    expect(res.items[0].name).toBe('Direct');
    expect(res.items[0].percentage).toBe(93.8);
  });

  it('computes exact non-overlapping current and previous date windows for 7/28/90d presets', () => {
    const fixedNow = new Date('2026-12-21T10:00:00Z');
    const r28 = computeDateRange(28, fixedNow);
    expect(r28.startDate).toBe('2026-11-24');
    expect(r28.endDate).toBe('2026-12-21');
    expect(r28.previousStartDate).toBe('2026-10-27');
    expect(r28.previousEndDate).toBe('2026-11-23');
    expect(r28.dateKeys).toHaveLength(28);

    expect(computeDateRange(7, fixedNow).dateKeys).toHaveLength(7);
    expect(computeDateRange(90, fixedNow).dateKeys).toHaveLength(90);
    expect(formatDuration(134)).toBe('2m 14s');
  });

  it('builds safe RFC-4180 CSV content neutralizing formula injection', () => {
    const csv = buildCsvContent(['Query', 'Clicks'], [['=HYPERLINK("http://evil")', 5], ['pixel, 11', 2]]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"pixel, 11",2');
  });
});

describe('Server Action RBAC, Failure Handling & Zero Credential Exposure', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSettingsMock.mockResolvedValue({ analytics: {} });
  });

  it('blocks unauthenticated and Normal users on getGoogleMetrics and refreshGoogleMetrics', async () => {
    verifySessionMock.mockResolvedValue({ id: 'u1', role: 'Normal' });
    const res1 = await getGoogleMetrics({ days: 28 });
    expect(res1.ok).toBe(false);
    expect(res1.error).toMatch(/Unauthorized/i);

    const res2 = await refreshGoogleMetrics(28);
    expect(res2.ok).toBe(false);
    expect(res2.error).toMatch(/Unauthorized/i);
  });

  it('returns an explicit error state with zero mock data when GA4/GSC APIs fail', async () => {
    verifySessionMock.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
    process.env.GA4_PROPERTY_ID = '433245053';
    process.env.SEARCH_CONSOLE_SITE_URL = 'https://sphinix.xyz/';

    getGoogleApiClientsMock.mockResolvedValue({
      analyticsClient: {
        runReport: vi.fn().mockRejectedValue(new Error('GA4 quota exceeded')),
      },
      searchconsole: {
        searchanalytics: {
          query: vi.fn().mockRejectedValue(new Error('GSC 403 forbidden')),
        },
      },
    });

    const result = await getGoogleMetrics({ days: 28 });
    expect(result.ok).toBe(false);
    expect(result.ga4.ok).toBe(false);
    expect(result.ga4.error).toMatch(/GA4 quota exceeded/i);
    expect(result.ga4.data).toBeNull();
    expect(result.gsc.ok).toBe(false);
    expect(result.gsc.error).toMatch(/GSC 403 forbidden/i);
    expect(result.gsc.data).toBeNull();

    // Ensure no hardcoded mock numbers or credentials leaked
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('503');
    expect(serialized).not.toContain('Organic Search');
    expect(serialized).not.toContain('BEGIN PRIVATE KEY');
  });

  it('calls revalidatePath("/dashboard") on refreshGoogleMetrics', async () => {
    verifySessionMock.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
    getGoogleApiClientsMock.mockResolvedValue(null);

    const result = await refreshGoogleMetrics(7);
    expect(revalidatePathMock).toHaveBeenCalledWith('/dashboard');
    expect(result.setupRequired).toBe(true);
    expect(result.ga4.data).toBeNull();
  });
});

describe('SiteKitDashboard UI Acceptance Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders header metadata, visible donut legend counts, top pages, and top queries without mock data', () => {
    const fixture = makeLiveMetricsFixture();
    render(<SiteKitDashboard initialMetrics={fixture} />);

    // Exact date range, timezone, property badges, and Last updated timestamp
    expect(screen.getByText(/2026-11-24 to 2026-12-21 \(28d\)/)).toBeInTheDocument();
    expect(screen.getByText(/TZ: Asia\/Dhaka/)).toBeInTheDocument();
    expect(screen.getByText(/GA4 Property: 433245053/)).toBeInTheDocument();
    expect(screen.getByText(/Search Console: https:\/\/sphinix\.xyz\//)).toBeInTheDocument();
    expect(screen.getByText(/Last updated:/)).toBeInTheDocument();

    // Visible donut legend counts (not hover-only) + zero hardcoded Organic Search 65%
    expect(screen.getByText('Direct')).toBeInTheDocument();
    expect(screen.getByText('136')).toBeInTheDocument();
    expect(screen.getByText('93.8%')).toBeInTheDocument();
    expect(screen.queryByText('Organic Search')).not.toBeInTheDocument();

    // Clicks = 0 with prev = 2 must show -100%, NEVER -16.7%
    expect(screen.getByText('-100%')).toBeInTheDocument();
    expect(screen.queryByText(/16\.7%/)).not.toBeInTheDocument();

    // Top Pages tab populates real GA4 row
    fireEvent.click(screen.getByRole('tab', { name: /Top Pages/i }));
    expect(screen.getByText('/phones/samsung/samsung-galaxy-s26-ultra')).toBeInTheDocument();
    expect(screen.getByText('7.1%')).toBeInTheDocument();

    // Top Queries tab populates real GSC query + CTR + Position
    fireEvent.click(screen.getByRole('tab', { name: /Top Queries/i }));
    expect(screen.getByText('galaxy s26 ultra vs iphone 18 pro max')).toBeInTheDocument();
    expect(screen.getByText('#19.4')).toBeInTheDocument();
  });

  it('shows error alert and zero mock metrics when API returns failure state', () => {
    const failed = {
      ok: false,
      setupRequired: false,
      error: 'GA4 Data API failed: 403 Permission denied',
      meta: {
        days: 28,
        startDate: '2026-11-24',
        endDate: '2026-12-21',
        timeZone: 'UTC',
        lastUpdated: '2026-12-21T09:00:00.000Z',
        ga4PropertyId: '433245053',
        searchConsoleUrl: 'https://sphinix.xyz/',
      },
      ga4: { ok: false, error: 'GA4 Data API failed: 403 Permission denied', data: null },
      gsc: { ok: false, error: 'Search Console API failed: 500 Backend error', data: null },
    };

    render(<SiteKitDashboard initialMetrics={failed} />);
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/403 Permission denied/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('Organic Search')).not.toBeInTheDocument();
    expect(screen.queryByText('503')).not.toBeInTheDocument();
  });

  it('switches date preset (7d) and refreshes timestamp via server action', async () => {
    verifySessionMock.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
    process.env.GA4_PROPERTY_ID = '433245053';
    process.env.SEARCH_CONSOLE_SITE_URL = 'https://sphinix.xyz/';
    getSettingsMock.mockResolvedValue({ analytics: {} });
    getGoogleApiClientsMock.mockResolvedValue({
      analyticsClient: {
        runReport: vi.fn().mockResolvedValue([
          {
            metadata: { timeZone: 'Asia/Dhaka' },
            rows: [
              {
                dimensionValues: [{ value: 'current' }],
                metricValues: [
                  { value: '42' },
                  { value: '44' },
                  { value: '12' },
                  { value: '0.27' },
                  { value: '75' },
                  { value: '60' },
                ],
              },
            ],
          },
        ]),
      },
      searchconsole: {
        searchanalytics: {
          query: vi.fn().mockResolvedValue({ data: { rows: [] } }),
        },
      },
    });

    const fixture = makeLiveMetricsFixture();
    render(<SiteKitDashboard initialMetrics={fixture} />);

    // Initial timestamp from fixture (2026-12-21T09:00:00Z in Asia/Dhaka = 3:00:00 PM)
    const initialTimestampText = screen.getByText(/Last updated:/).textContent;

    fireEvent.click(screen.getByRole('button', { name: '7d' }));

    await waitFor(() => {
      expect(screen.getAllByText(/\(7d\)/).length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText('42').length).toBeGreaterThanOrEqual(1);
    });

    // Click Refresh button -> revalidates /dashboard and updates timestamp
    fireEvent.click(screen.getByRole('button', { name: /Refresh/i }));

    await waitFor(() => {
      expect(revalidatePathMock).toHaveBeenCalledWith('/dashboard');
      expect(screen.getByText(/Last updated:/).textContent).not.toBe(initialTimestampText);
    });
  });

  it('shows explicit "New (no baseline)" badge on PublishTrendsChart when prior month had 0 items', () => {
    const nowIso = new Date().toISOString();
    render(
      <PublishTrendsChart
        devices={[{ id: 'd1', status: 'published', createdAt: nowIso }]}
        blogs={[{ id: 1, status: 'published', createdAt: nowIso }]}
      />
    );

    expect(screen.getByText(/New \(no baseline\)/i)).toBeInTheDocument();
    expect(screen.queryByText('+100%')).not.toBeInTheDocument();
  });
});
