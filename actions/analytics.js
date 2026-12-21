'use server';

import { revalidatePath } from 'next/cache';
import { getGoogleApiClients } from '@/lib/analytics/google-clients';
import { getSettings } from './settings';
import { requireRole, ROLE_GROUPS } from '@/lib/auth-guards';
import {
  computeDateRange,
  computeMetricDelta,
  formatDuration,
  formatRatioPercent,
  formatShortDateLabel,
  normalizeBreakdownRows,
  parseGa4Date,
} from '@/lib/analytics/metrics-helpers';

function sanitizeApiError(err, fallback = 'API request failed') {
  const raw = err?.message || err?.errors?.[0]?.message || fallback;
  return String(raw)
    .replace(/\/[^\s]*google-credentials\.json/gi, '[credentials-file]')
    .replace(/-----BEGIN[^-]+-----[\s\S]*?-----END[^-]+-----/g, '[redacted-key]')
    .slice(0, 300);
}

function parseIntMetric(row, idx) {
  return parseInt(row?.metricValues?.[idx]?.value || '0', 10) || 0;
}

function parseFloatMetric(row, idx) {
  const val = parseFloat(row?.metricValues?.[idx]?.value || '0');
  return Number.isFinite(val) ? val : 0;
}

function extractPathFromUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.pathname + (parsed.search || '');
  } catch {
    return String(rawUrl || '/');
  }
}

/**
 * Fetches live GA4 Data API metrics for the given current + previous date windows.
 * Never returns mock or sample fallback data.
 */
async function fetchGa4Report(analyticsClient, ga4PropertyId, range) {
  const property = `properties/${ga4PropertyId}`;
  const currentRange = { startDate: range.startDate, endDate: range.endDate };

  const [
    [overviewRes],
    [dailyRes],
    [channelsRes],
    [locationsRes],
    [devicesRes],
    [pagesRes],
  ] = await Promise.all([
    analyticsClient.runReport({
      property,
      dateRanges: [
        { startDate: range.startDate, endDate: range.endDate, name: 'current' },
        { startDate: range.previousStartDate, endDate: range.previousEndDate, name: 'previous' },
      ],
      metrics: [
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'engagedSessions' },
        { name: 'engagementRate' },
        { name: 'averageSessionDuration' },
        { name: 'screenPageViews' },
      ],
    }),
    analyticsClient.runReport({
      property,
      dateRanges: [currentRange],
      dimensions: [{ name: 'date' }],
      metrics: [
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'screenPageViews' },
      ],
      orderBys: [{ dimension: { dimensionName: 'date' } }],
    }),
    analyticsClient.runReport({
      property,
      dateRanges: [currentRange],
      dimensions: [{ name: 'sessionDefaultChannelGroup' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 20,
    }),
    analyticsClient.runReport({
      property,
      dateRanges: [currentRange],
      dimensions: [{ name: 'country' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 20,
    }),
    analyticsClient.runReport({
      property,
      dateRanges: [currentRange],
      dimensions: [{ name: 'deviceCategory' }],
      metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 10,
    }),
    analyticsClient.runReport({
      property,
      dateRanges: [currentRange],
      dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }],
      metrics: [
        { name: 'screenPageViews' },
        { name: 'activeUsers' },
        { name: 'sessions' },
        { name: 'engagementRate' },
        { name: 'averageSessionDuration' },
      ],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 25,
    }),
  ]);

  // 1. Parse overview totals (current vs previous)
  const emptyOverview = {
    activeUsers: 0,
    sessions: 0,
    engagedSessions: 0,
    engagementRate: 0,
    averageSessionDuration: 0,
    screenPageViews: 0,
  };
  let currentTotals = { ...emptyOverview };
  let previousTotals = { ...emptyOverview };

  for (const row of overviewRes?.rows || []) {
    const rangeName = row?.dimensionValues?.[0]?.value || 'current';
    const parsed = {
      activeUsers: parseIntMetric(row, 0),
      sessions: parseIntMetric(row, 1),
      engagedSessions: parseIntMetric(row, 2),
      engagementRate: parseFloatMetric(row, 3),
      averageSessionDuration: parseFloatMetric(row, 4),
      screenPageViews: parseIntMetric(row, 5),
    };
    if (rangeName === 'previous') {
      previousTotals = parsed;
    } else {
      currentTotals = parsed;
    }
  }

  const timeZone = overviewRes?.metadata?.timeZone || 'UTC';

  // 2. Parse daily trend with continuous dated points across range.dateKeys
  const dailyByIso = new Map();
  for (const row of dailyRes?.rows || []) {
    const isoDate = parseGa4Date(row?.dimensionValues?.[0]?.value);
    if (!isoDate) continue;
    dailyByIso.set(isoDate, {
      users: parseIntMetric(row, 0),
      sessions: parseIntMetric(row, 1),
      pageViews: parseIntMetric(row, 2),
    });
  }

  const visitorsTrend = range.dateKeys.map((isoDate) => {
    const entry = dailyByIso.get(isoDate) || { users: 0, sessions: 0, pageViews: 0 };
    return {
      isoDate,
      date: formatShortDateLabel(isoDate),
      users: entry.users,
      sessions: entry.sessions,
      pageViews: entry.pageViews,
    };
  });

  // 3. Parse dimension breakdowns (sessions + users; never hardcoded percentages)
  const mapBreakdown = (res) =>
    normalizeBreakdownRows(
      (res?.rows || []).map((row) => ({
        name: row?.dimensionValues?.[0]?.value || '(not set)',
        sessions: parseIntMetric(row, 0),
        users: parseIntMetric(row, 1),
      })),
      5
    );

  const channels = mapBreakdown(channelsRes);
  const locations = mapBreakdown(locationsRes);
  const devices = mapBreakdown(devicesRes);

  // 4. Parse & merge top pages by pagePath
  const pagesMap = new Map();
  for (const row of pagesRes?.rows || []) {
    const pagePath = row?.dimensionValues?.[0]?.value || '/';
    const pageTitle = row?.dimensionValues?.[1]?.value || pagePath;
    const pageviews = parseIntMetric(row, 0);
    const users = parseIntMetric(row, 1);
    const sessions = parseIntMetric(row, 2);
    const engagementRate = parseFloatMetric(row, 3);
    const avgDuration = parseFloatMetric(row, 4);

    if (!pagesMap.has(pagePath)) {
      pagesMap.set(pagePath, {
        path: pagePath,
        title: pageTitle,
        pageviews,
        users,
        sessions,
        weightedEngagement: engagementRate * Math.max(sessions, 1),
        weightedDuration: avgDuration * Math.max(sessions, 1),
        weightTotal: Math.max(sessions, 1),
      });
    } else {
      const existing = pagesMap.get(pagePath);
      const w = Math.max(sessions, 1);
      existing.pageviews += pageviews;
      existing.users += users;
      existing.sessions += sessions;
      existing.weightedEngagement += engagementRate * w;
      existing.weightedDuration += avgDuration * w;
      existing.weightTotal += w;
    }
  }

  const topPages = Array.from(pagesMap.values())
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, 20)
    .map((p) => {
      const engagementRatio = p.weightTotal > 0 ? p.weightedEngagement / p.weightTotal : 0;
      const avgSec = p.weightTotal > 0 ? p.weightedDuration / p.weightTotal : 0;
      return {
        path: p.path,
        title: p.title,
        pageviews: p.pageviews,
        users: p.users,
        sessions: p.sessions,
        engagementRate: engagementRatio,
        engagementRateFormatted: formatRatioPercent(engagementRatio),
        averageSessionDuration: avgSec,
        sessionDurationFormatted: formatDuration(avgSec),
      };
    });

  // 5. Truthful period-over-period deltas
  const deltas = {
    activeUsers: computeMetricDelta(currentTotals.activeUsers, previousTotals.activeUsers),
    sessions: computeMetricDelta(currentTotals.sessions, previousTotals.sessions),
    engagedSessions: computeMetricDelta(currentTotals.engagedSessions, previousTotals.engagedSessions),
    engagementRate: computeMetricDelta(
      currentTotals.engagementRate * 100,
      previousTotals.engagementRate * 100,
      { unit: '%', decimals: 1 }
    ),
    averageSessionDuration: computeMetricDelta(
      currentTotals.averageSessionDuration,
      previousTotals.averageSessionDuration,
      { unit: 's', decimals: 0 }
    ),
    screenPageViews: computeMetricDelta(currentTotals.screenPageViews, previousTotals.screenPageViews),
  };

  return {
    timeZone,
    totals: currentTotals,
    previousTotals,
    deltas,
    visitorsTrend,
    breakdowns: {
      channels,
      locations,
      devices,
    },
    topPages,
  };
}

/**
 * Fetches live Google Search Console API metrics for current + previous periods.
 * Never returns mock or sample fallback data.
 */
async function fetchGscReport(searchconsole, searchConsoleUrl, range) {
  const [
    curTotalsRes,
    prevTotalsRes,
    curDailyRes,
    prevDailyRes,
    queriesRes,
    pagesRes,
  ] = await Promise.all([
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.startDate,
        endDate: range.endDate,
      },
    }),
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.previousStartDate,
        endDate: range.previousEndDate,
      },
    }),
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.startDate,
        endDate: range.endDate,
        dimensions: ['date'],
        rowLimit: 500,
      },
    }),
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.previousStartDate,
        endDate: range.previousEndDate,
        dimensions: ['date'],
        rowLimit: 500,
      },
    }),
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.startDate,
        endDate: range.endDate,
        dimensions: ['query'],
        rowLimit: 25,
      },
    }),
    searchconsole.searchanalytics.query({
      siteUrl: searchConsoleUrl,
      requestBody: {
        startDate: range.startDate,
        endDate: range.endDate,
        dimensions: ['page'],
        rowLimit: 25,
      },
    }),
  ]);

  const parseAggregate = (res) => {
    const row = res?.data?.rows?.[0];
    if (!row) {
      return { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    }
    return {
      clicks: Math.round(Number(row.clicks) || 0),
      impressions: Math.round(Number(row.impressions) || 0),
      ctr: Number(row.ctr) || 0,
      position: Math.round((Number(row.position) || 0) * 10) / 10,
    };
  };

  const totals = parseAggregate(curTotalsRes);
  const previousTotals = parseAggregate(prevTotalsRes);

  // Align daily points across current window + corresponding offset in previous window
  const curByDate = new Map();
  for (const row of curDailyRes?.data?.rows || []) {
    const iso = row?.keys?.[0];
    if (iso) {
      curByDate.set(iso, {
        clicks: Math.round(Number(row.clicks) || 0),
        impressions: Math.round(Number(row.impressions) || 0),
        ctr: Number(row.ctr) || 0,
        position: Math.round((Number(row.position) || 0) * 10) / 10,
      });
    }
  }

  const prevByDate = new Map();
  for (const row of prevDailyRes?.data?.rows || []) {
    const iso = row?.keys?.[0];
    if (iso) {
      prevByDate.set(iso, {
        clicks: Math.round(Number(row.clicks) || 0),
        impressions: Math.round(Number(row.impressions) || 0),
        ctr: Number(row.ctr) || 0,
        position: Math.round((Number(row.position) || 0) * 10) / 10,
      });
    }
  }

  // Build previous-period date key list matching range.dateKeys length
  const prevStartParts = range.previousStartDate.split('-').map(Number);
  const prevStartUtc = new Date(Date.UTC(prevStartParts[0], prevStartParts[1] - 1, prevStartParts[2]));

  const searchTrend = range.dateKeys.map((isoDate, idx) => {
    const prevDateObj = new Date(prevStartUtc);
    prevDateObj.setUTCDate(prevStartUtc.getUTCDate() + idx);
    const prevIso = prevDateObj.toISOString().split('T')[0];

    const cur = curByDate.get(isoDate) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const prev = prevByDate.get(prevIso) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };

    return {
      isoDate,
      date: formatShortDateLabel(isoDate),
      previousIsoDate: prevIso,
      clicks: cur.clicks,
      previousClicks: prev.clicks,
      impressions: cur.impressions,
      previousImpressions: prev.impressions,
      ctr: Math.round(cur.ctr * 1000) / 10,
      position: cur.position,
      previousPosition: prev.position,
    };
  });

  const topQueries = (queriesRes?.data?.rows || []).map((row) => ({
    query: row?.keys?.[0] || '',
    clicks: Math.round(Number(row.clicks) || 0),
    impressions: Math.round(Number(row.impressions) || 0),
    ctr: Number(row.ctr) || 0,
    ctrFormatted: formatRatioPercent(row.ctr),
    position: Math.round((Number(row.position) || 0) * 10) / 10,
  }));

  const topPages = (pagesRes?.data?.rows || []).map((row) => {
    const fullUrl = row?.keys?.[0] || '';
    return {
      page: fullUrl,
      path: extractPathFromUrl(fullUrl),
      clicks: Math.round(Number(row.clicks) || 0),
      impressions: Math.round(Number(row.impressions) || 0),
      ctr: Number(row.ctr) || 0,
      ctrFormatted: formatRatioPercent(row.ctr),
      position: Math.round((Number(row.position) || 0) * 10) / 10,
    };
  });

  const deltas = {
    clicks: computeMetricDelta(totals.clicks, previousTotals.clicks),
    impressions: computeMetricDelta(totals.impressions, previousTotals.impressions),
    ctr: computeMetricDelta(totals.ctr * 100, previousTotals.ctr * 100, { unit: '%', decimals: 1 }),
    // Lower average position is better (e.g., 22.0 -> 19.4 = improved/green)
    position: computeMetricDelta(totals.position, previousTotals.position, {
      lowerIsBetter: true,
      unit: 'pos',
      decimals: 1,
    }),
  };

  return {
    totals,
    previousTotals,
    deltas,
    searchTrend,
    topQueries,
    topPages,
  };
}

/**
 * -----------------------------------------------------------------------------
 * ANALYTICS ACTION: getGoogleMetrics
 * -----------------------------------------------------------------------------
 * @description Server-only RBAC-protected fetch of real GA4 Data API + Search Console API metrics.
 *              Never returns mock/sample fallback data; surfaces explicit per-source errors instead.
 * @security Restricted to authenticated dashboard staff (`ROLE_GROUPS.EDITORIAL`).
 *           Credentials are never returned to the client.
 * @param {{ days?: 7 | 28 | 90 }} [options]
 */
export async function getGoogleMetrics(options = {}) {
  const days = options?.days ?? 28;
  const range = computeDateRange(days);
  const lastUpdated = new Date().toISOString();

  try {
    try {
      await requireRole(ROLE_GROUPS.EDITORIAL, 'Unauthorized. Dashboard access required.');
    } catch {
      return {
        ok: false,
        setupRequired: false,
        error: 'Unauthorized. Editorial access required.',
        meta: {
          days: range.days,
          startDate: range.startDate,
          endDate: range.endDate,
          previousStartDate: range.previousStartDate,
          previousEndDate: range.previousEndDate,
          timeZone: 'UTC',
          lastUpdated,
          ga4PropertyId: null,
          ga4Url: null,
          searchConsoleUrl: null,
          gscUrl: null,
        },
        ga4: { ok: false, error: 'Unauthorized', data: null },
        gsc: { ok: false, error: 'Unauthorized', data: null },
      };
    }

    const settings = await getSettings();
    const rawGa4Prop = String(
      process.env.GA4_PROPERTY_ID || settings?.analytics?.ga4PropertyId || ''
    )
      .trim()
      .replace(/^properties\//i, '');
    const ga4PropertyId = /^\d+$/.test(rawGa4Prop) ? rawGa4Prop : '';
    const searchConsoleUrl = String(
      process.env.SEARCH_CONSOLE_SITE_URL || settings?.analytics?.searchConsoleUrl || ''
    ).trim();

    const baseMeta = {
      days: range.days,
      startDate: range.startDate,
      endDate: range.endDate,
      previousStartDate: range.previousStartDate,
      previousEndDate: range.previousEndDate,
      timeZone: 'UTC',
      lastUpdated,
      ga4PropertyId: ga4PropertyId || null,
      ga4Url: ga4PropertyId
        ? `https://analytics.google.com/analytics/web/#/p${ga4PropertyId}/reports/intelligenthome`
        : null,
      searchConsoleUrl: searchConsoleUrl || null,
      gscUrl: searchConsoleUrl
        ? `https://search.google.com/search-console/performance/search-analytics?resource_id=${encodeURIComponent(searchConsoleUrl)}`
        : null,
    };

    const apiClients = await getGoogleApiClients();
    if (!apiClients) {
      return {
        ok: false,
        setupRequired: true,
        error:
          'Google service account credentials are missing. Configure GOOGLE_CLIENT_EMAIL and GOOGLE_PRIVATE_KEY (or provide data/google-credentials.json on the server).',
        meta: baseMeta,
        ga4: { ok: false, error: 'Credentials not configured', data: null },
        gsc: { ok: false, error: 'Credentials not configured', data: null },
      };
    }

    if (!ga4PropertyId && !searchConsoleUrl) {
      return {
        ok: false,
        setupRequired: true,
        error:
          'Neither GA4_PROPERTY_ID (numeric property ID) nor SEARCH_CONSOLE_SITE_URL is configured.',
        meta: baseMeta,
        ga4: { ok: false, error: 'GA4_PROPERTY_ID not configured', data: null },
        gsc: { ok: false, error: 'SEARCH_CONSOLE_SITE_URL not configured', data: null },
      };
    }

    const { analyticsClient, searchconsole } = apiClients;

    const [ga4Outcome, gscOutcome] = await Promise.all([
      ga4PropertyId
        ? fetchGa4Report(analyticsClient, ga4PropertyId, range)
            .then((data) => ({ ok: true, error: null, data }))
            .catch((err) => ({
              ok: false,
              error: `GA4 Data API failed: ${sanitizeApiError(err)}`,
              data: null,
            }))
        : Promise.resolve({
            ok: false,
            error: rawGa4Prop
              ? 'GA4 Property ID must be numeric (e.g. 433245053), not a G- measurement ID.'
              : 'GA4_PROPERTY_ID is not configured.',
            data: null,
          }),
      searchConsoleUrl
        ? fetchGscReport(searchconsole, searchConsoleUrl, range)
            .then((data) => ({ ok: true, error: null, data }))
            .catch((err) => ({
              ok: false,
              error: `Search Console API failed: ${sanitizeApiError(err)}`,
              data: null,
            }))
        : Promise.resolve({
            ok: false,
            error: 'SEARCH_CONSOLE_SITE_URL is not configured.',
            data: null,
          }),
    ]);

    const resolvedTimeZone = ga4Outcome.data?.timeZone || 'UTC';
    const anyOk = ga4Outcome.ok || gscOutcome.ok;

    return {
      ok: anyOk,
      setupRequired: false,
      error: anyOk
        ? null
        : [ga4Outcome.error, gscOutcome.error].filter(Boolean).join(' | '),
      meta: {
        ...baseMeta,
        timeZone: resolvedTimeZone,
        lastUpdated: new Date().toISOString(),
      },
      ga4: ga4Outcome,
      gsc: gscOutcome,
    };
  } catch (error) {
    console.error('Error fetching Google Metrics:', error);
    return {
      ok: false,
      setupRequired: false,
      error: `Analytics fetch failed: ${sanitizeApiError(error)}`,
      meta: {
        days: range.days,
        startDate: range.startDate,
        endDate: range.endDate,
        previousStartDate: range.previousStartDate,
        previousEndDate: range.previousEndDate,
        timeZone: 'UTC',
        lastUpdated,
        ga4PropertyId: null,
        ga4Url: null,
        searchConsoleUrl: null,
        gscUrl: null,
      },
      ga4: { ok: false, error: sanitizeApiError(error), data: null },
      gsc: { ok: false, error: sanitizeApiError(error), data: null },
    };
  }
}

/**
 * Server action invoked by the Dashboard Refresh button.
 * Revalidates the `/dashboard` route cache and returns fresh live GA4 & GSC metrics.
 *
 * @param {number} [days=28]
 */
export async function refreshGoogleMetrics(days = 28) {
  try {
    await requireRole(ROLE_GROUPS.EDITORIAL, 'Unauthorized. Dashboard access required.');
  } catch {
    return {
      ok: false,
      setupRequired: false,
      error: 'Unauthorized. Editorial access required.',
      ga4: { ok: false, error: 'Unauthorized', data: null },
      gsc: { ok: false, error: 'Unauthorized', data: null },
    };
  }

  revalidatePath('/dashboard');
  return await getGoogleMetrics({ days });
}
