'use client';

import React, { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Calendar } from 'lucide-react';
import { computeMetricDelta } from '@/lib/analytics/metrics-helpers';
import SiteKitDeltaBadge from './SiteKitDeltaBadge';

export default function PublishTrendsChart({ devices = [], blogs = [] }) {
  const [timeframe, setTimeframe] = useState('last6'); // 'last6', 'last12', 'thisYear', 'byYear'

  const chartData = useMemo(() => {
    const now = new Date();
    const publishedDevices = (devices || []).filter((d) => (d.status || '').toLowerCase() === 'published');
    const publishedBlogs = (blogs || []).filter((b) => (b.status || '').toLowerCase() === 'published');

    if (timeframe === 'byYear') {
      const yearMap = {};
      const allItems = [...publishedDevices, ...publishedBlogs];

      let minYear = now.getFullYear();
      let maxYear = now.getFullYear();

      allItems.forEach((item) => {
        if (item.createdAt) {
          const y = new Date(item.createdAt).getFullYear();
          if (!Number.isNaN(y)) {
            minYear = Math.min(minYear, y);
            maxYear = Math.max(maxYear, y);
          }
        }
      });

      for (let y = minYear; y <= maxYear; y++) {
        yearMap[y] = { name: `${y}`, Phones: 0, Blogs: 0 };
      }

      publishedDevices.forEach((d) => {
        if (d.createdAt) {
          const y = new Date(d.createdAt).getFullYear();
          if (yearMap[y]) yearMap[y].Phones += 1;
        }
      });

      publishedBlogs.forEach((b) => {
        if (b.createdAt) {
          const y = new Date(b.createdAt).getFullYear();
          if (yearMap[y]) yearMap[y].Blogs += 1;
        }
      });

      return Object.values(yearMap);
    }

    const numMonths = timeframe === 'last12' ? 12 : 6;
    const months = [];

    if (timeframe === 'thisYear') {
      const year = now.getFullYear();
      for (let m = 0; m < 12; m++) {
        const d = new Date(year, m, 1);
        months.push({
          label: d.toLocaleString('en-US', { month: 'short' }),
          year,
          month: m,
        });
      }
    } else {
      for (let i = numMonths - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
          label:
            d.toLocaleString('en-US', { month: 'short' }) +
            (numMonths > 6 ? ` '${String(d.getFullYear()).slice(-2)}` : ''),
          year: d.getFullYear(),
          month: d.getMonth(),
        });
      }
    }

    return months.map((m) => {
      const pCount = publishedDevices.filter((d) => {
        if (!d.createdAt) return false;
        const dt = new Date(d.createdAt);
        return dt.getFullYear() === m.year && dt.getMonth() === m.month;
      }).length;

      const bCount = publishedBlogs.filter((b) => {
        if (!b.createdAt) return false;
        const dt = new Date(b.createdAt);
        return dt.getFullYear() === m.year && dt.getMonth() === m.month;
      }).length;

      return {
        name: m.label,
        Phones: pCount,
        Blogs: bCount,
      };
    });
  }, [devices, blogs, timeframe]);

  const currentItem = chartData[chartData.length - 1] || { name: 'Current', Phones: 0, Blogs: 0 };
  const previousItem = chartData[chartData.length - 2] || null;
  const currentTotal = currentItem.Phones + currentItem.Blogs;
  const previousTotal = previousItem ? previousItem.Phones + previousItem.Blogs : 0;
  const periodDelta = previousItem ? computeMetricDelta(currentTotal, previousTotal) : null;

  return (
    <section
      aria-labelledby="publishing-trends-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col h-[310px] w-full"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 id="publishing-trends-heading" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Publishing Trends
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Published phones &amp; articles by creation date
            {previousItem ? ` (${currentItem.name} vs ${previousItem.name})` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <label htmlFor="publish-trends-timeframe" className="sr-only">
              Publishing trends timeframe
            </label>
            <select
              id="publish-trends-timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="bg-transparent text-slate-800 dark:text-white font-medium outline-none cursor-pointer pr-1"
            >
              <option value="last6" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">
                Last 6 Months
              </option>
              <option value="last12" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">
                Last 12 Months
              </option>
              <option value="thisYear" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">
                This Year ({new Date().getFullYear()})
              </option>
              <option value="byYear" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">
                By Year
              </option>
            </select>
          </div>

          {periodDelta && <SiteKitDeltaBadge delta={periodDelta} compact />}
        </div>
      </div>

      <div className="flex-1 w-full min-h-0" aria-label="Published phones and articles bar chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} dy={6} />
            <YAxis
              axisLine={false}
              tickLine={false}
              width={32}
              tick={{ fill: '#64748b', fontSize: 11 }}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
              }}
              cursor={{ fill: 'rgba(148, 163, 184, 0.1)' }}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
            <Bar dataKey="Phones" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={14} />
            <Bar dataKey="Blogs" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={14} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
