import React from 'react';
import Link from 'next/link';
import { Award, CheckCircle2, ArrowUpRight, Scale } from 'lucide-react';
import { generateBrandSlug } from '@/lib/utils';

export default function ComparisonVerdict({ verdict }) {
  if (!verdict || !verdict.deviceA || !verdict.deviceB) return null;

  const { deviceA, deviceB, summary, highlights = [], chooseA = [], chooseB = [], tierInfo } = verdict;
  const urlA = `/phones/${generateBrandSlug(deviceA.brand || deviceA.brandName || 'phone')}/${deviceA.id}`;
  const urlB = `/phones/${generateBrandSlug(deviceB.brand || deviceB.brandName || 'phone')}/${deviceB.id}`;

  return (
    <section
      aria-labelledby="comparison-verdict-heading"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      {/* Top Verdict Banner */}
      <div className="bg-gradient-to-r from-brand-50/80 via-purple-50/50 to-slate-50 dark:from-brand-950/40 dark:via-purple-950/30 dark:to-slate-900 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-lg bg-brand-600/10 text-brand-600 dark:text-brand-400">
            <Award className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2
            id="comparison-verdict-heading"
            className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight"
          >
            Quick Verdict &amp; Key Differences
          </h2>
        </div>
        {tierInfo && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300 border border-brand-200 dark:border-brand-800/60">
            {tierInfo.shortLabel}
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {/* Editorial Summary */}
        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          {summary}
        </p>

        {/* Key Spec Comparison Highlights */}
        {highlights.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
              At-a-Glance Spec Edge
            </h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {highlights.map((item) => {
                const winnerName =
                  item.winner === 'a'
                    ? deviceA.name
                    : item.winner === 'b'
                      ? deviceB.name
                      : 'Tie';
                return (
                  <li
                    key={item.label}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {item.label}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          item.winner === 'tie'
                            ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {item.winner === 'tie' ? 'Tie' : `Edge: ${winnerName}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {deviceA.name}
                        </span>
                        <span
                          className={`font-bold ${
                            item.winner === 'a'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.valueA}
                        </span>
                      </div>
                      <div className="min-w-0 text-right">
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {deviceB.name}
                        </span>
                        <span
                          className={`font-bold ${
                            item.winner === 'b'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.valueB}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Choose Device A vs Choose Device B */}
        {(chooseA.length > 0 || chooseB.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            {/* Device A Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2.5">
                  Choose {deviceA.name} if...
                </h3>
                <ul className="space-y-2">
                  {chooseA.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
                      <CheckCircle2 className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={urlA}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline self-start"
              >
                Full {deviceA.name} specs
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Device B Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2.5">
                  Choose {deviceB.name} if...
                </h3>
                <ul className="space-y-2">
                  {chooseB.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
                      <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href={urlB}
                className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline self-start"
              >
                Full {deviceB.name} specs
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
