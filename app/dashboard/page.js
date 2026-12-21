import React from 'react';
import Link from 'next/link';
import { getDevices } from '@/actions/devices';
import { getUsers } from '@/actions/users';
import { getGoogleMetrics } from '@/actions/analytics';
import { allBlogs } from '@/actions/blogs';
import SiteKitDashboard from './_components/SiteKitDashboard';
import PublishTrendsChart from './_components/PublishTrendsChart';
import {
  Smartphone,
  FileText,
  Users,
  Star,
  Plus,
  Settings,
  Edit3,
  AlertTriangle,
  Trash2,
  MousePointerClick,
  FileClock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getDeviceFirstImage } from '@/lib/utils';

export const dynamic = 'force-dynamic';

function getSortTimestamp(item) {
  const raw = item?.createdAt || item?.updatedAt || item?.date;
  if (!raw) return 0;
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function formatShortDate(raw) {
  if (!raw) return 'Date unknown';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default async function DashboardPage() {
  const [devices, blogs, users, googleMetrics] = await Promise.all([
    getDevices(),
    allBlogs(),
    getUsers(),
    getGoogleMetrics({ days: 28 }),
  ]);

  const safeDevices = Array.isArray(devices) ? devices : [];
  const safeBlogs = Array.isArray(blogs) ? blogs : [];
  const safeUsers = Array.isArray(users) ? users : [];

  // Reconciled Phone KPIs: Published + Drafts + Trash === Total
  const publishedPhones = safeDevices.filter((d) => d.status === 'published').length;
  const draftPhones = safeDevices.filter((d) => d.status === 'draft').length;
  const trashedPhones = safeDevices.filter((d) => d.status === 'trash').length;
  const totalPhones = publishedPhones + draftPhones + trashedPhones;

  // Manually flagged "Top Rated" active (non-trashed) published phones
  const publishedTopRatedPhones = safeDevices.filter(
    (d) => d.status === 'published' && Boolean(d.isTopRated)
  ).length;
  const draftTopRatedPhones = safeDevices.filter(
    (d) => d.status === 'draft' && Boolean(d.isTopRated)
  ).length;

  // Reconciled Blog KPIs: Published + Drafts + Trash === Total
  const publishedBlogs = safeBlogs.filter((b) => b.status === 'published').length;
  const draftBlogs = safeBlogs.filter((b) => b.status === 'draft').length;
  const trashedBlogs = safeBlogs.filter((b) => b.status === 'trash').length;
  const totalBlogs = publishedBlogs + draftBlogs + trashedBlogs;

  // Recents: strictly exclude TRASH and sort newest first by createdAt/updatedAt
  const recentPhones = safeDevices
    .filter((d) => d.status !== 'trash')
    .sort((a, b) => getSortTimestamp(b) - getSortTimestamp(a))
    .slice(0, 6);

  const recentBlogs = safeBlogs
    .filter((b) => b.status !== 'trash')
    .sort((a, b) => getSortTimestamp(b) - getSortTimestamp(a))
    .slice(0, 6);

  // Actionable Overview Alerts
  const alerts = [];
  if (googleMetrics?.gsc?.ok && googleMetrics.gsc.data?.totals?.clicks === 0) {
    const imps = googleMetrics.gsc.data.totals.impressions || 0;
    alerts.push({
      id: 'zero-clicks',
      tone: 'amber',
      icon: MousePointerClick,
      title: `0 search clicks in last ${googleMetrics.meta?.days || 28}d`,
      detail: `${imps.toLocaleString()} Search Console impressions with 0 clicks — review titles & top queries.`,
      href: '#site-kit-summary-heading',
      cta: 'Inspect Search Data',
    });
  }

  const totalDrafts = draftPhones + draftBlogs;
  if (totalDrafts > 0) {
    alerts.push({
      id: 'drafts-waiting',
      tone: 'blue',
      icon: FileClock,
      title: `${totalDrafts} draft ${totalDrafts === 1 ? 'item' : 'items'} waiting`,
      detail: `${draftPhones} phone ${draftPhones === 1 ? 'draft' : 'drafts'}, ${draftBlogs} article ${draftBlogs === 1 ? 'draft' : 'drafts'}.`,
      href: draftPhones > 0 ? '/dashboard/phones' : '/dashboard/blogs',
      cta: 'Review Drafts',
    });
  }

  const totalTrash = trashedPhones + trashedBlogs;
  if (totalTrash > 0) {
    alerts.push({
      id: 'trash-items',
      tone: 'rose',
      icon: Trash2,
      title: `${totalTrash} ${totalTrash === 1 ? 'item' : 'items'} in Trash`,
      detail: `${trashedPhones} ${trashedPhones === 1 ? 'phone' : 'phones'}, ${trashedBlogs} ${trashedBlogs === 1 ? 'article' : 'articles'} can be restored or purged.`,
      href: trashedPhones > 0 ? '/dashboard/phones' : '/dashboard/blogs',
      cta: 'Manage Trash',
    });
  }

  if (googleMetrics && (!googleMetrics.ga4?.ok || !googleMetrics.gsc?.ok)) {
    alerts.push({
      id: 'analytics-warning',
      tone: 'rose',
      icon: AlertTriangle,
      title: 'Analytics connection issue',
      detail:
        googleMetrics.error ||
        [googleMetrics.ga4?.error, googleMetrics.gsc?.error].filter(Boolean).join(' • '),
      href: '#site-kit-summary-heading',
      cta: 'View Details',
    });
  }

  const alertToneStyles = {
    amber:
      'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200',
    blue:
      'bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 text-blue-900 dark:text-blue-200',
    rose:
      'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200',
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Platform Dashboard</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
            Overview of your Sphinix Mobile catalog, publishing activity, and live Google analytics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/dashboard/phones/new">
            <Button className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-sm">
              <Plus className="w-4 h-4" aria-hidden="true" /> Add Phone
            </Button>
          </Link>
          <Link href="/dashboard/blogs/new">
            <Button
              variant="secondary"
              className="flex items-center gap-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white rounded-xl shadow-sm"
            >
              <FileText className="w-4 h-4" aria-hidden="true" /> Add Blog
            </Button>
          </Link>
          <Link href="/dashboard/settings">
            <Button variant="outline" className="flex items-center gap-2 rounded-xl border-slate-200 dark:border-slate-800">
              <Settings className="w-4 h-4" aria-hidden="true" /> Settings
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Reconciled Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Total Phones (Published + Drafts + Trash === Total) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between min-h-[132px] relative overflow-hidden group">
          <div className="flex justify-between items-start z-10 relative">
            <div>
              <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Total Phones</div>
              <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {totalPhones}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-3 z-10 relative flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{publishedPhones} Published</span>
            <span aria-hidden="true">•</span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">{draftPhones} Drafts</span>
            <span aria-hidden="true">•</span>
            <span className="text-rose-600 dark:text-rose-400 font-medium">{trashedPhones} Trash</span>
          </div>
        </div>

        {/* Card 2: Total Articles (Published + Drafts + Trash === Total) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between min-h-[132px] relative overflow-hidden group">
          <div className="flex justify-between items-start z-10 relative">
            <div>
              <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Total Articles</div>
              <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {totalBlogs}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-3 z-10 relative flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{publishedBlogs} Published</span>
            <span aria-hidden="true">•</span>
            <span className="text-amber-600 dark:text-amber-400 font-medium">{draftBlogs} Drafts</span>
            <span aria-hidden="true">•</span>
            <span className="text-rose-600 dark:text-rose-400 font-medium">{trashedBlogs} Trash</span>
          </div>
        </div>

        {/* Card 3: Registered Users */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm flex flex-col justify-between min-h-[132px] relative overflow-hidden group">
          <div className="flex justify-between items-start z-10 relative">
            <div>
              <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-1">Registered Users</div>
              <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {safeUsers.length}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-3 z-10 relative">
            Total accounts (admin directory)
          </div>
        </div>

        {/* Card 4: Top Rated Phones (Explicitly defined as manually flagged isTopRated) */}
        <div className="bg-gradient-to-br from-brand-600 to-brand-700 rounded-2xl p-5 shadow-sm flex flex-col justify-between min-h-[132px] relative overflow-hidden text-white">
          <div className="flex justify-between items-start z-10 relative">
            <div>
              <div className="text-sm font-medium text-brand-100 mb-1">Featured Top Rated</div>
              <div className="text-3xl font-bold tabular-nums">{publishedTopRatedPhones}</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center text-white backdrop-blur-sm">
              <Star className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
          <div className="text-xs text-brand-100 mt-3 z-10 relative">
            Published phones with &ldquo;Top Rated&rdquo; flag
            {draftTopRatedPhones > 0 ? ` (+${draftTopRatedPhones} in drafts)` : ''}
          </div>
        </div>
      </div>

      {/* Actionable Alerts Row */}
      {alerts.length > 0 && (
        <section aria-label="Dashboard action alerts" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {alerts.map((alert) => {
            const Icon = alert.icon;
            return (
              <div
                key={alert.id}
                className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 ${alertToneStyles[alert.tone]}`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{alert.title}</div>
                    <p className="text-[11px] opacity-90 mt-0.5 line-clamp-2">{alert.detail}</p>
                  </div>
                </div>
                <Link
                  href={alert.href}
                  className="text-[11px] font-bold underline whitespace-nowrap shrink-0 mt-0.5"
                >
                  {alert.cta}
                </Link>
              </div>
            );
          })}
        </section>
      )}

      {/* Live Google Site Kit Summary (Real GA4 + Search Console APIs) */}
      <SiteKitDashboard initialMetrics={googleMetrics} />

      {/* Publishing Trends */}
      <div className="w-full">
        <PublishTrendsChart devices={safeDevices} blogs={safeBlogs} />
      </div>

      {/* Recent Active Content Tables (Excludes Trash, Sorted Newest First with Dates) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recently Added Phones */}
        <section
          aria-labelledby="recent-phones-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden flex flex-col"
        >
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div>
              <h2 id="recent-phones-heading" className="text-base font-bold text-slate-900 dark:text-white">
                Recently Added Phones
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active catalog only (Trash excluded)</p>
            </div>
            <Link
              href="/dashboard/phones"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
            >
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {recentPhones.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No active phones added yet.</div>
            ) : (
              recentPhones.map((phone) => {
                const phoneImg = getDeviceFirstImage(phone);
                return (
                  <div
                    key={phone.id}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700 overflow-hidden relative">
                        {phoneImg ? (
                          <img src={phoneImg} alt={phone.name} className="w-full h-full object-contain p-1" />
                        ) : (
                          <Smartphone className="w-5 h-5 text-slate-400" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {phone.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span>{phone.brand}</span>
                          <span aria-hidden="true">•</span>
                          <time dateTime={phone.createdAt ? new Date(phone.createdAt).toISOString() : undefined}>
                            {formatShortDate(phone.createdAt || phone.updatedAt)}
                          </time>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider ${
                          phone.status === 'published'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-500/20'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200/60 dark:border-amber-500/20'
                        }`}
                      >
                        {phone.status}
                      </span>
                      <Link
                        href={`/dashboard/phones/${phone.id}/edit`}
                        aria-label={`Edit ${phone.name}`}
                        className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-900/30 dark:hover:text-brand-400 flex items-center justify-center text-slate-500 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Recent Articles */}
        <section
          aria-labelledby="recent-articles-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden flex flex-col"
        >
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div>
              <h2 id="recent-articles-heading" className="text-base font-bold text-slate-900 dark:text-white">
                Recent Articles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active articles only (Trash excluded)</p>
            </div>
            <Link
              href="/dashboard/blogs"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
            >
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {recentBlogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No active articles written yet.</div>
            ) : (
              recentBlogs.map((blog) => (
                <div
                  key={blog.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700 overflow-hidden relative">
                      {blog.coverImage || blog.image ? (
                        <img
                          src={blog.coverImage || blog.image}
                          alt={blog.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <FileText className="w-5 h-5 text-slate-400" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {blog.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <span>{blog.category || 'Uncategorized'}</span>
                        <span aria-hidden="true">•</span>
                        <time dateTime={blog.createdAt ? new Date(blog.createdAt).toISOString() : undefined}>
                          {formatShortDate(blog.createdAt || blog.date)}
                        </time>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider ${
                        blog.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-500/20'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200/60 dark:border-amber-500/20'
                      }`}
                    >
                      {blog.status}
                    </span>
                    <Link
                      href={`/dashboard/blogs/${blog.id}/edit`}
                      aria-label={`Edit ${blog.title}`}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-900/30 dark:hover:text-brand-400 flex items-center justify-center text-slate-500 transition-colors"
                    >
                      <Edit3 className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
