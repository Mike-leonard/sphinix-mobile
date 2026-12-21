'use client';

import React, { useState } from 'react';
import { AlertCircle, ExternalLink } from 'lucide-react';

export default function SiteKitTopContentTable({ ga4, gsc, meta }) {
  const [source, setSource] = useState('ga4'); // 'ga4' | 'gsc'

  const ga4Pages = ga4?.ok && Array.isArray(ga4.data?.topPages) ? ga4.data.topPages : [];
  const gscPages = gsc?.ok && Array.isArray(gsc.data?.topPages) ? gsc.data.topPages : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 id="top-pages-table-heading" className="text-sm font-bold text-slate-900 dark:text-white">
            Top Pages ({meta?.days || 28}d)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {source === 'ga4'
              ? 'Page views, active users, sessions, engagement rate, and duration from GA4.'
              : 'Search clicks, impressions, CTR, and average rank per landing page from Search Console.'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Top pages data source"
          className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto"
        >
          <button
            type="button"
            aria-pressed={source === 'ga4'}
            onClick={() => setSource('ga4')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              source === 'ga4'
                ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            GA4 Pages ({ga4Pages.length})
          </button>
          <button
            type="button"
            aria-pressed={source === 'gsc'}
            onClick={() => setSource('gsc')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              source === 'gsc'
                ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Search Pages ({gscPages.length})
          </button>
        </div>
      </div>

      {source === 'ga4' ? (
        !ga4?.ok ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{ga4?.error || 'Failed to load GA4 top pages.'}</span>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="top-pages-table-heading"
            className="overflow-x-auto max-h-[380px] rounded-xl border border-slate-200 dark:border-slate-800"
          >
            <table className="w-full text-left border-collapse min-w-[640px] text-sm">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 z-10">
                <tr>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 w-[44%]">
                    Page
                  </th>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Views
                  </th>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Users
                  </th>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Sessions
                  </th>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Engagement
                  </th>
                  <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                    Avg. Duration
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ga4Pages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-sm text-slate-500">
                      GA4 returned 0 page rows for this date range.
                    </td>
                  </tr>
                ) : (
                  ga4Pages.map((item, idx) => (
                    <tr key={`${item.path}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="text-xs text-slate-400 tabular-nums mt-0.5">{idx + 1}.</span>
                          <div className="min-w-0">
                            <a
                              href={item.path.startsWith('/') ? item.path : `/${item.path}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-brand-700 dark:text-brand-300 hover:underline inline-flex items-center gap-1 max-w-[320px] truncate"
                            >
                              <span className="truncate">{item.path}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                            </a>
                            {item.title && item.title !== item.path && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[320px]">
                                {item.title}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                        {item.pageviews.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.users.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.sessions.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.engagementRateFormatted}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                        {item.sessionDurationFormatted}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )
      ) : !gsc?.ok ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{gsc?.error || 'Failed to load Search Console top pages.'}</span>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="top-pages-table-heading"
          className="overflow-x-auto max-h-[380px] rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table className="w-full text-left border-collapse min-w-[600px] text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 z-10">
              <tr>
                <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 w-[50%]">
                  Search Landing Page
                </th>
                <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                  Clicks
                </th>
                <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                  Impressions
                </th>
                <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                  CTR
                </th>
                <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 text-right">
                  Avg. Position
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {gscPages.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                    Search Console returned 0 page rows for this date range.
                  </td>
                </tr>
              ) : (
                gscPages.map((item, idx) => (
                  <tr key={`${item.page}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-slate-400 tabular-nums">{idx + 1}.</span>
                        <a
                          href={item.page}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-brand-700 dark:text-brand-300 hover:underline inline-flex items-center gap-1 max-w-[360px] truncate"
                        >
                          <span className="truncate">{item.path}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                        </a>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white tabular-nums">
                      {item.clicks.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                      {item.impressions.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                      {item.ctrFormatted}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                      #{item.position.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
