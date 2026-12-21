'use client';

import React, { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { AlertCircle } from 'lucide-react';
import { formatDuration, formatRatioPercent } from '@/lib/analytics/metrics-helpers';
import SiteKitDeltaBadge from './SiteKitDeltaBadge';

export default function SiteKitVisitorsChart({ ga4, meta }) {
  const [dimension, setDimension] = useState('channels'); // 'channels' | 'locations' | 'devices'

  if (!ga4?.ok || !ga4.data) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-5 flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200"
      >
        <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-bold">Google Analytics (GA4) Data Unavailable</p>
          <p className="text-xs mt-1">{ga4?.error || 'Could not load GA4 report.'}</p>
        </div>
      </div>
    );
  }

  const { totals, deltas, visitorsTrend = [], breakdowns = {} } = ga4.data;
  const activeBreakdown = breakdowns[dimension] || { totalSessions: 0, items: [] };
  const pieItems = activeBreakdown.items || [];
  const dimensionLabel =
    dimension === 'locations' ? 'Locations' : dimension === 'devices' ? 'Devices' : 'Channels';

  return (
    <div className="space-y-5">
      {/* Engagement & Session Summary Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Users ({meta?.days || 28}d)
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
              {totals.activeUsers.toLocaleString()}
            </div>
            <div className="mt-1">
              <SiteKitDeltaBadge delta={deltas?.activeUsers} compact />
            </div>
          </div>

          <div className="border-l border-slate-200 dark:border-slate-800 pl-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Engagement Rate</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {formatRatioPercent(totals.engagementRate)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {totals.engagedSessions.toLocaleString()} of {totals.sessions.toLocaleString()} sessions
            </div>
          </div>

          <div className="border-l border-slate-200 dark:border-slate-800 pl-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Avg. Session Duration</div>
            <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {formatDuration(totals.averageSessionDuration)}
            </div>
            <div className="mt-1">
              <SiteKitDeltaBadge delta={deltas?.averageSessionDuration} showAbs={false} compact />
            </div>
          </div>
        </div>

        {/* Breakdown Dimension Switcher */}
        <div
          role="group"
          aria-label="GA4 session breakdown dimension"
          className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start md:self-auto"
        >
          {[
            { id: 'channels', label: 'Channels' },
            { id: 'locations', label: 'Locations' },
            { id: 'devices', label: 'Devices' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={dimension === opt.id}
              onClick={() => setDimension(opt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                dimension === opt.id
                  ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Daily Trend (Left) + Breakdown Donut & Visible Counts Legend (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Trend Line Chart */}
        <div className="lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Daily Visitors &amp; Page Views
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {visitorsTrend.length} daily points
            </span>
          </div>

          {visitorsTrend.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500">
              No daily visitor records for this date range.
            </div>
          ) : (
            <div className="h-[240px] w-full" aria-label="Daily GA4 visitors and page views trend chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={visitorsTrend} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    minTickGap={24}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }} />
                  <Line
                    type="monotone"
                    name="Active Users"
                    dataKey="users"
                    stroke="#1a73e8"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    type="monotone"
                    name="Page Views"
                    dataKey="pageViews"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Breakdown Donut + Visible Session Counts Legend */}
        <div className="lg:col-span-5 lg:border-l border-slate-100 dark:border-slate-800 lg:pl-6 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Sessions by {dimensionLabel}
            </h3>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total: {activeBreakdown.totalSessions.toLocaleString()} sessions
            </span>
          </div>

          {pieItems.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 text-center px-4">
              No {dimensionLabel.toLowerCase()} session data recorded for this period.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="w-[180px] h-[180px] relative shrink-0" aria-label={`Sessions by ${dimensionLabel} donut chart`}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieItems}
                      innerRadius={50}
                      outerRadius={78}
                      paddingAngle={2}
                      dataKey="sessions"
                      nameKey="name"
                      stroke="none"
                    >
                      {pieItems.map((entry, idx) => (
                        <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      formatter={(val, _name, item) => [
                        `${Number(val).toLocaleString()} sessions (${item?.payload?.percentage ?? 0}%)`,
                        item?.payload?.name || '',
                      ]}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                  <span className="text-base font-bold text-slate-900 dark:text-white">
                    {activeBreakdown.totalSessions.toLocaleString()}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">
                    Sessions
                  </span>
                </div>
              </div>

              {/* Visible counts + percentages legend (not hover-only) */}
              <ul className="flex-1 w-full space-y-2 text-xs">
                {pieItems.map((entry) => (
                  <li
                    key={entry.name}
                    className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: entry.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {entry.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {entry.sessions.toLocaleString()}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 w-11 text-right">
                        {entry.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
