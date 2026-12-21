'use client';

import React from 'react';
import { AlertCircle, ExternalLink } from 'lucide-react';

export default function SiteKitTopQueriesTable({ gsc, meta }) {
  if (!gsc?.ok || !gsc.data) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 p-4 flex items-start gap-3 text-xs text-rose-800 dark:text-rose-200"
      >
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{gsc?.error || 'Failed to load Search Console top queries.'}</span>
      </div>
    );
  }

  const topQueries = Array.isArray(gsc.data.topQueries) ? gsc.data.topQueries : [];

  const buildQueryInspectUrl = (query) => {
    if (!meta?.searchConsoleUrl) return null;
    return `https://search.google.com/search-console/performance/search-analytics?resource_id=${encodeURIComponent(
      meta.searchConsoleUrl
    )}&query=*${encodeURIComponent(query)}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="top-queries-table-heading" className="text-sm font-bold text-slate-900 dark:text-white">
            Top Search Queries ({meta?.days || 28}d)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clicks, impressions, CTR, and average Google ranking position from Search Console.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {topQueries.length} {topQueries.length === 1 ? 'query' : 'queries'}
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="top-queries-table-heading"
        className="overflow-x-auto max-h-[380px] rounded-xl border border-slate-200 dark:border-slate-800"
      >
        <table className="w-full text-left border-collapse min-w-[560px] text-sm">
          <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 z-10">
            <tr>
              <th scope="col" className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 w-[50%]">
                Query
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
            {topQueries.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                  Search Console returned 0 search queries for this date range.
                </td>
              </tr>
            ) : (
              topQueries.map((item, idx) => {
                const gscLink = buildQueryInspectUrl(item.query);
                return (
                  <tr key={`${item.query}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-slate-400 tabular-nums">{idx + 1}.</span>
                        {gscLink ? (
                          <a
                            href={gscLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-brand-700 dark:text-brand-300 hover:underline inline-flex items-center gap-1 max-w-[380px] truncate"
                          >
                            <span className="truncate">{item.query}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[380px]">
                            {item.query}
                          </span>
                        )}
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
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
