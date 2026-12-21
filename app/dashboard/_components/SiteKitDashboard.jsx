'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Users,
  MousePointerClick,
  FileText,
  Search as SearchIcon,
  Eye,
  BarChart3,
  Activity,
  Award,
  RefreshCw,
  Download,
  ExternalLink,
  AlertTriangle,
  Calendar,
  Clock,
  Globe,
} from 'lucide-react';
import { getGoogleMetrics, refreshGoogleMetrics } from '@/actions/analytics';
import { VALID_DATE_PRESETS, buildCsvContent, formatRatioPercent } from '@/lib/analytics/metrics-helpers';
import { Button } from '@/components/ui/button';
import SiteKitDeltaBadge from './SiteKitDeltaBadge';
import SiteKitVisitorsChart from './SiteKitVisitorsChart';
import SiteKitSearchTrafficChart from './SiteKitSearchTrafficChart';
import SiteKitTopContentTable from './SiteKitTopContentTable';
import SiteKitTopQueriesTable from './SiteKitTopQueriesTable';

function formatLastUpdated(isoString, timeZone) {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  try {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      timeZone: timeZone || 'UTC',
    });
  } catch {
    return date.toISOString();
  }
}

function triggerCsvDownload(filename, headers, rows) {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading analytics data">
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
    </div>
  );
}

export default function SiteKitDashboard({ initialMetrics }) {
  const [metrics, setMetrics] = useState(initialMetrics);
  const [days, setDays] = useState(initialMetrics?.meta?.days || 28);
  const [activeTab, setActiveTab] = useState('visitors');
  const [isPending, startTransition] = useTransition();

  const meta = metrics?.meta || {};
  const ga4 = metrics?.ga4 || { ok: false, error: 'GA4 data unavailable', data: null };
  const gsc = metrics?.gsc || { ok: false, error: 'Search Console data unavailable', data: null };

  const handlePresetChange = (nextDays) => {
    if (nextDays === days && !isPending) return;
    setDays(nextDays);
    startTransition(async () => {
      const updated = await getGoogleMetrics({ days: nextDays });
      setMetrics(updated);
    });
  };

  const handleRefresh = () => {
    startTransition(async () => {
      const updated = await refreshGoogleMetrics(days);
      setMetrics(updated);
    });
  };

  const handleExportActiveCsv = () => {
    const stamp = `${meta.startDate || 'start'}_to_${meta.endDate || 'end'}`;
    if (activeTab === 'visitors' && ga4.ok && ga4.data?.visitorsTrend?.length) {
      triggerCsvDownload(
        `ga4-visitors-${stamp}.csv`,
        ['Date', 'Active Users', 'Sessions', 'Page Views'],
        ga4.data.visitorsTrend.map((r) => [r.isoDate, r.users, r.sessions, r.pageViews])
      );
    } else if (activeTab === 'search_traffic' && gsc.ok && gsc.data?.searchTrend?.length) {
      triggerCsvDownload(
        `gsc-search-traffic-${stamp}.csv`,
        ['Date', 'Clicks', 'Previous Clicks', 'Impressions', 'Previous Impressions', 'CTR (%)', 'Avg Position'],
        gsc.data.searchTrend.map((r) => [
          r.isoDate,
          r.clicks,
          r.previousClicks,
          r.impressions,
          r.previousImpressions,
          r.ctr,
          r.position,
        ])
      );
    } else if (activeTab === 'content' && ga4.ok && ga4.data?.topPages?.length) {
      triggerCsvDownload(
        `ga4-top-pages-${stamp}.csv`,
        ['Page Path', 'Title', 'Page Views', 'Active Users', 'Sessions', 'Engagement Rate', 'Avg Session Duration'],
        ga4.data.topPages.map((p) => [
          p.path,
          p.title,
          p.pageviews,
          p.users,
          p.sessions,
          p.engagementRateFormatted,
          p.sessionDurationFormatted,
        ])
      );
    } else if (activeTab === 'queries' && gsc.ok && gsc.data?.topQueries?.length) {
      triggerCsvDownload(
        `gsc-top-queries-${stamp}.csv`,
        ['Query', 'Clicks', 'Impressions', 'CTR', 'Avg Position'],
        gsc.data.topQueries.map((q) => [q.query, q.clicks, q.impressions, q.ctrFormatted, q.position])
      );
    }
  };

  const canExportCsv =
    (activeTab === 'visitors' && Boolean(ga4.ok && ga4.data?.visitorsTrend?.length)) ||
    (activeTab === 'search_traffic' && Boolean(gsc.ok && gsc.data?.searchTrend?.length)) ||
    (activeTab === 'content' && Boolean(ga4.ok && ga4.data?.topPages?.length)) ||
    (activeTab === 'queries' && Boolean(gsc.ok && gsc.data?.topQueries?.length));

  const tabs = [
    { id: 'visitors', label: 'GA4 Visitors & Breakdown', icon: Users },
    { id: 'search_traffic', label: 'Search Console Traffic', icon: MousePointerClick },
    { id: 'content', label: 'Top Pages', icon: FileText },
    { id: 'queries', label: 'Top Queries', icon: SearchIcon },
  ];

  const ga4Totals = ga4.data?.totals;
  const ga4Deltas = ga4.data?.deltas;
  const gscTotals = gsc.data?.totals;
  const gscDeltas = gsc.data?.deltas;

  return (
    <section
      aria-labelledby="site-kit-summary-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden"
    >
      {/* Header: Title, Exact Date Range, Timezone, Properties, Last Updated, Presets & Refresh */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2
              id="site-kit-summary-heading"
              className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2"
            >
              Site Kit Summary
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Live API
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400 mt-1.5">
              {meta.startDate && meta.endDate && (
                <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {meta.startDate} to {meta.endDate} ({meta.days || days}d)
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                TZ: {meta.timeZone || 'UTC'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                Last updated: {formatLastUpdated(meta.lastUpdated, meta.timeZone)}
              </span>
            </div>
          </div>

          {/* Controls: Date presets + Refresh + CSV Export */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Analytics date range presets"
              className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1"
            >
              {VALID_DATE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isPending}
                  aria-pressed={days === preset}
                  onClick={() => handlePresetChange(preset)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                    days === preset
                      ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {preset}d
                </button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={handleRefresh}
              className="rounded-xl border-slate-200 dark:border-slate-700 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canExportCsv || isPending}
              onClick={handleExportActiveCsv}
              className="rounded-xl border-slate-200 dark:border-slate-700 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Connected Property Source Links */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {meta.ga4PropertyId ? (
            <a
              href={meta.ga4Url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/20 font-medium hover:underline"
            >
              <span>GA4 Property: {meta.ga4PropertyId}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500">
              GA4 Property: Not configured
            </span>
          )}

          {meta.searchConsoleUrl ? (
            <a
              href={meta.gscUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/20 font-medium hover:underline"
            >
              <span>Search Console: {meta.searchConsoleUrl}</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500">
              Search Console: Not configured
            </span>
          )}

          {meta.previousStartDate && meta.previousEndDate && (
            <span className="text-slate-500 dark:text-slate-400 ml-auto">
              Compared to prior {meta.days || days}d ({meta.previousStartDate} to {meta.previousEndDate})
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {/* Setup Required Banner (no mock numbers!) */}
        {metrics?.setupRequired && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1 text-sm text-amber-900 dark:text-amber-200 space-y-1.5">
              <p className="font-bold">Google Analytics / Search Console Setup Required</p>
              <p className="text-amber-800 dark:text-amber-300/90">{metrics.error}</p>
              <div className="pt-1">
                <Link href="/dashboard/settings/analytics">
                  <Button size="sm" variant="outline" className="border-amber-300 dark:border-amber-600 text-amber-800 dark:text-amber-200">
                    Open Analytics Settings
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Per-Source Live API Error Banners (never mock fallback) */}
        {!metrics?.setupRequired && (!ga4.ok || !gsc.ok) && (
          <div
            role="alert"
            className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-4 space-y-1.5 text-sm"
          >
            <div className="flex items-center gap-2 font-bold text-rose-800 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Analytics API Error (showing live status only — no sample data)</span>
            </div>
            {!ga4.ok && (
              <p className="text-xs text-rose-700 dark:text-rose-300/90">
                <strong>GA4:</strong> {ga4.error || 'Failed to fetch GA4 metrics.'}
              </p>
            )}
            {!gsc.ok && (
              <p className="text-xs text-rose-700 dark:text-rose-300/90">
                <strong>Search Console:</strong> {gsc.error || 'Failed to fetch Search Console metrics.'}
              </p>
            )}
          </div>
        )}

        {isPending ? (
          <LoadingSkeleton />
        ) : (
          !metrics?.setupRequired && (
            <>
              {/* 6 Real Overview KPI Tiles with Truthful Deltas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
                {/* 1. GA4 Active Users */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>GA4 Users</span>
                    <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">
                    {ga4.ok ? ga4Totals.activeUsers.toLocaleString() : '—'}
                  </div>
                  {ga4.ok ? (
                    <SiteKitDeltaBadge delta={ga4Deltas?.activeUsers} compact />
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>

                {/* 2. GA4 Sessions & Engaged */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>GA4 Sessions</span>
                    <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">
                    {ga4.ok ? ga4Totals.sessions.toLocaleString() : '—'}
                  </div>
                  {ga4.ok ? (
                    <div className="space-y-1">
                      <SiteKitDeltaBadge delta={ga4Deltas?.sessions} showAbs={false} compact />
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ga4Totals.engagedSessions.toLocaleString()} engaged ({formatRatioPercent(ga4Totals.engagementRate)})
                      </div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>

                {/* 3. GA4 Page Views */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>Page Views</span>
                    <Eye className="w-4 h-4 text-purple-600 dark:text-purple-400" aria-hidden="true" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">
                    {ga4.ok ? ga4Totals.screenPageViews.toLocaleString() : '—'}
                  </div>
                  {ga4.ok ? (
                    <SiteKitDeltaBadge delta={ga4Deltas?.screenPageViews} compact />
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>

                {/* 4. GSC Search Clicks */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>Search Clicks</span>
                    <MousePointerClick className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">
                    {gsc.ok ? gscTotals.clicks.toLocaleString() : '—'}
                  </div>
                  {gsc.ok ? (
                    <SiteKitDeltaBadge delta={gscDeltas?.clicks} compact />
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>

                {/* 5. GSC Search Impressions */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>Impressions</span>
                    <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white">
                    {gsc.ok ? gscTotals.impressions.toLocaleString() : '—'}
                  </div>
                  {gsc.ok ? (
                    <SiteKitDeltaBadge delta={gscDeltas?.impressions} compact />
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>

                {/* 6. GSC Avg. Position & CTR (lower position = green) */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>Avg. Position</span>
                    <Award className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white">
                      {gsc.ok ? (gscTotals.position > 0 ? gscTotals.position.toFixed(1) : '—') : '—'}
                    </span>
                    {gsc.ok && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        CTR {formatRatioPercent(gscTotals.ctr)}
                      </span>
                    )}
                  </div>
                  {gsc.ok ? (
                    <SiteKitDeltaBadge delta={gscDeltas?.position} showAbs={false} compact />
                  ) : (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400">Unavailable</span>
                  )}
                </div>
              </div>

              {/* Accessible Tabs Navigation */}
              <div
                role="tablist"
                aria-label="Site Kit report views"
                className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800"
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`sitekit-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`sitekit-panel-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer rounded-t-lg ${
                        isActive
                          ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300 font-bold'
                          : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 dark:text-slate-500'}`}
                        aria-hidden="true"
                      />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Panels */}
              <div
                id={`sitekit-panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`sitekit-tab-${activeTab}`}
              >
                {activeTab === 'visitors' && <SiteKitVisitorsChart ga4={ga4} meta={meta} />}
                {activeTab === 'search_traffic' && <SiteKitSearchTrafficChart gsc={gsc} meta={meta} />}
                {activeTab === 'content' && <SiteKitTopContentTable ga4={ga4} gsc={gsc} meta={meta} />}
                {activeTab === 'queries' && <SiteKitTopQueriesTable gsc={gsc} meta={meta} />}
              </div>
            </>
          )
        )}
      </div>
    </section>
  );
}
