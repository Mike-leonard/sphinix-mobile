'use client';

import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

/**
 * Renders a truthful period-over-period delta badge with accessible text + color contrast.
 * Never relies on color alone; supports lower-is-better metrics (e.g. Search Console Avg. Position).
 */
export default function SiteKitDeltaBadge({ delta, showAbs = true, compact = false }) {
  if (!delta) return null;

  const { isPositive, direction, label, absLabel, status } = delta;

  let toneClasses = 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800';
  if (isPositive === true) {
    toneClasses = 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15';
  } else if (isPositive === false) {
    toneClasses = 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/15';
  }

  const Icon =
    status === 'no_baseline' || status === 'no_data' || direction === 'flat'
      ? Minus
      : direction === 'up'
        ? TrendingUp
        : TrendingDown;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'}`}>
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${toneClasses}`}>
        <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
      {showAbs && absLabel && absLabel !== '—' && (
        <span className="text-slate-500 dark:text-slate-400 font-normal">
          ({absLabel})
        </span>
      )}
    </div>
  );
}
