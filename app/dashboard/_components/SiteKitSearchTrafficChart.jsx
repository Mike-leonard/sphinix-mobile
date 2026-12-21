'use client';

import React, { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { AlertCircle, ExternalLink } from 'lucide-react';
import { formatRatioPercent } from '@/lib/analytics/metrics-helpers';
import SiteKitDeltaBadge from './SiteKitDeltaBadge';

export default function SiteKitSearchTrafficChart({ gsc, meta }) {
  const [selectedMetric, setSelectedMetric] = useState('impressions'); // 'impressions' | 'clicks' | 'position'

  if (!gsc?.ok || !gsc.data) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-5 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200"
      >
        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-bold">Google Search Console Data Unavailable</p>
          <p className="text-xs mt-1">{gsc?.error || 'Could not load Search Console report.'}</p>
        </div>
      </div>
    );
  }

  const { totals, deltas, searchTrend = [] } = gsc.data;

  const metricMeta = {
    impressions: {
      title: 'Impressions',
      currentKey: 'impressions',
      previousKey: 'previousImpressions',
      stroke: '#5c6bc0',
      prevStroke: '#9fa8da',
      reversed: false,
    },
    clicks: {
      title: 'Clicks',
      currentKey: 'clicks',
      previousKey: 'previousClicks',
      stroke: '#188038',
      prevStroke: '#81c995',
      reversed: false,
    },
    position: {
      title: 'Average Position (lower is better)',
      currentKey: 'position',
      previousKey: 'previousPosition',
      stroke: '#0d9488',
      prevStroke: '#99f6e4',
      reversed: true,
    },
  };

  const activeConfig = metricMeta[selectedMetric];

  const kpiCards = [
    {
      id: 'impressions',
      label: 'Total Impressions',
      value: totals.impressions.toLocaleString(),
      delta: deltas?.impressions,
      selectable: true,
      accent: 'bg-indigo-500',
    },
    {
      id: 'clicks',
      label: 'Total Clicks',
      value: totals.clicks.toLocaleString(),
      delta: deltas?.clicks,
      selectable: true,
      accent: 'bg-emerald-500',
    },
    {
      id: 'ctr',
      label: 'Average CTR',
      value: formatRatioPercent(totals.ctr),
      delta: deltas?.ctr,
      selectable: false,
      accent: 'bg-amber-500',
    },
    {
      id: 'position',
      label: 'Average Position',
      value: totals.position > 0 ? `#${totals.position.toFixed(1)}` : '—',
      delta: deltas?.position,
      selectable: true,
      accent: 'bg-teal-500',
      hint: 'Lower rank number is better',
    },
  ];

  return (
    <div className="space-y-5">
      {/* 4 Real Search Console KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpiCards.map((card) => {
          const isSelected = card.selectable && selectedMetric === card.id;
          const Tag = card.selectable ? 'button' : 'div';
          return (
            <Tag
              key={card.id}
              {...(card.selectable
                ? {
                    type: 'button',
                    onClick: () => setSelectedMetric(card.id),
                    'aria-pressed': isSelected,
                  }
                : {})}
              className={`relative text-left p-4 rounded-xl border transition-all overflow-hidden ${
                isSelected
                  ? 'bg-slate-50 dark:bg-slate-800/70 border-brand-500/70 ring-1 ring-brand-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              } ${card.selectable ? 'cursor-pointer hover:border-brand-400' : ''}`}
            >
              {isSelected && <div className={`absolute top-0 left-0 right-0 h-1 ${card.accent}`} />}
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">{card.label}</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white my-1.5">
                {card.value}
              </div>
              <SiteKitDeltaBadge delta={card.delta} compact />
              {card.hint && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.hint}</div>
              )}
            </Tag>
          );
        })}
      </div>

      {/* Dated Trend Chart (Current vs Previous Period) */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {activeConfig.title} — Current vs. Previous {meta?.days || 28} Days
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Search Console data may trail by 1–2 days
          </span>
        </div>

        {searchTrend.length === 0 ? (
          <div className="h-[250px] flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500">
            No Search Console daily trend points for this period.
          </div>
        ) : (
          <div className="h-[250px] w-full" aria-label={`Search Console ${activeConfig.title} trend chart`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={searchTrend} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                <XAxis
                  dataKey="date"
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  minTickGap={24}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  reversed={activeConfig.reversed}
                  allowDecimals={selectedMetric === 'position'}
                  width={40}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                <Line
                  type="monotone"
                  name={`${activeConfig.title} (Current)`}
                  dataKey={activeConfig.currentKey}
                  stroke={activeConfig.stroke}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  name="Previous Period"
                  dataKey={activeConfig.previousKey}
                  stroke={activeConfig.prevStroke}
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Footer Attribution */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>
          Source: Google Search Console{meta?.searchConsoleUrl ? ` (${meta.searchConsoleUrl})` : ''}
        </span>
        {meta?.gscUrl && (
          <a
            href={meta.gscUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand-600 dark:text-brand-400 font-medium hover:underline inline-flex items-center gap-1"
          >
            Open Search Console
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
