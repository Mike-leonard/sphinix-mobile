/**
 * Pure analytics helpers for date windows, truthful delta math,
 * formatting, breakdown normalization, and safe CSV export.
 */

export const VALID_DATE_PRESETS = [7, 28, 90];

export const BREAKDOWN_PALETTE = [
  '#1a73e8',
  '#188038',
  '#f9ab00',
  '#ea4335',
  '#8b5cf6',
  '#64748b',
];

/**
 * Formats a Date object as YYYY-MM-DD in UTC.
 * @param {Date} date
 * @returns {string}
 */
export function formatIsoDate(date) {
  const d = new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a YYYY-MM-DD string into a compact axis label (e.g. "Nov 24").
 * @param {string} isoDate
 * @returns {string}
 */
export function formatShortDateLabel(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/**
 * Converts a GA4 compact date ("YYYYMMDD") into ISO "YYYY-MM-DD".
 * @param {string} compact
 * @returns {string}
 */
export function parseGa4Date(compact) {
  const s = String(compact || '').trim();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  return s;
}

/**
 * Computes inclusive current and immediately preceding date ranges of `days` length.
 * Both GA4 and Search Console receive the exact same YYYY-MM-DD boundaries.
 *
 * @param {number} [rawDays=28] - Preset window in days (7, 28, or 90)
 * @param {Date} [now=new Date()]
 * @returns {{ days: number, startDate: string, endDate: string, previousStartDate: string, previousEndDate: string, dateKeys: string[] }}
 */
export function computeDateRange(rawDays = 28, now = new Date()) {
  const numericDays = Number(rawDays);
  const days = VALID_DATE_PRESETS.includes(numericDays) ? numericDays : 28;

  const endUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startUtc = new Date(endUtc);
  startUtc.setUTCDate(endUtc.getUTCDate() - (days - 1));

  const prevEndUtc = new Date(startUtc);
  prevEndUtc.setUTCDate(startUtc.getUTCDate() - 1);

  const prevStartUtc = new Date(prevEndUtc);
  prevStartUtc.setUTCDate(prevEndUtc.getUTCDate() - (days - 1));

  const dateKeys = [];
  for (let i = 0; i < days; i++) {
    const cur = new Date(startUtc);
    cur.setUTCDate(startUtc.getUTCDate() + i);
    dateKeys.push(formatIsoDate(cur));
  }

  return {
    days,
    startDate: formatIsoDate(startUtc),
    endDate: formatIsoDate(endUtc),
    previousStartDate: formatIsoDate(prevStartUtc),
    previousEndDate: formatIsoDate(prevEndUtc),
    dateKeys,
  };
}

/**
 * Computes truthful period-over-period delta math.
 *
 * Rules:
 * - Standard formula: ((current - previous) / previous) * 100
 * - previous === 0 && current > 0  => percent: null, status: 'no_baseline', label: 'New (no baseline)'
 * - previous === 0 && current === 0 => percent: null, status: 'flat', label: 'No change (0 prior)'
 * - current === 0 && previous > 0  => percent: -100, status: 'changed', label: '-100%'
 * - lowerIsBetter (e.g. Search Console Avg. Position):
 *     decrease (current < previous) => isPositive: true (green / improved)
 *     increase (current > previous) => isPositive: false (red / worsened)
 *     if either current === 0 or previous === 0 (no impressions), returns no baseline / no data cleanly.
 *
 * @param {number|null|undefined} rawCurrent
 * @param {number|null|undefined} rawPrevious
 * @param {{ lowerIsBetter?: boolean, unit?: string, decimals?: number }} [options]
 */
export function computeMetricDelta(rawCurrent, rawPrevious, options = {}) {
  const { lowerIsBetter = false, unit = '', decimals = 1 } = options;
  const current = Number(rawCurrent) || 0;
  const previous = Number(rawPrevious) || 0;
  const factor = Math.pow(10, decimals);
  const absDelta = Math.round((current - previous) * factor) / factor;

  // Special guard for position metrics where 0 means "no ranking / no impressions"
  if (lowerIsBetter && (current <= 0 || previous <= 0)) {
    if (current <= 0 && previous <= 0) {
      return {
        current,
        previous,
        absDelta: 0,
        percent: null,
        direction: 'flat',
        isPositive: null,
        status: 'no_data',
        label: 'No baseline',
        absLabel: '—',
      };
    }
    if (previous <= 0 && current > 0) {
      return {
        current,
        previous,
        absDelta: current,
        percent: null,
        direction: 'flat',
        isPositive: null,
        status: 'no_baseline',
        label: 'New (no baseline)',
        absLabel: 'no prior rank',
      };
    }
    return {
      current,
      previous,
      absDelta: -previous,
      percent: null,
      direction: 'down',
      isPositive: false,
      status: 'no_data',
      label: 'No current rank',
      absLabel: `was #${previous.toFixed(1)}`,
    };
  }

  if (previous === 0) {
    if (current === 0) {
      return {
        current,
        previous,
        absDelta: 0,
        percent: null,
        direction: 'flat',
        isPositive: null,
        status: 'flat',
        label: '0% (0 prior)',
        absLabel: '0 vs 0',
      };
    }
    return {
      current,
      previous,
      absDelta,
      percent: null,
      direction: 'up',
      isPositive: lowerIsBetter ? false : true,
      status: 'no_baseline',
      label: 'New (no baseline)',
      absLabel: `+${formatCompactDeltaNumber(absDelta, unit)} vs 0`,
    };
  }

  if (current === 0) {
    return {
      current,
      previous,
      absDelta,
      percent: -100,
      direction: 'down',
      isPositive: lowerIsBetter ? true : false,
      status: 'changed',
      label: '-100%',
      absLabel: `${formatCompactDeltaNumber(absDelta, unit)} vs ${formatCompactBase(previous, unit)}`,
    };
  }

  const rawPercent = ((current - previous) / previous) * 100;
  const percent = Math.round(rawPercent * 10) / 10;

  let direction = 'flat';
  if (absDelta > 0) direction = 'up';
  else if (absDelta < 0) direction = 'down';

  let isPositive = null;
  if (direction !== 'flat') {
    isPositive = lowerIsBetter ? absDelta < 0 : absDelta > 0;
  }

  const sign = percent > 0 ? '+' : '';
  const absSign = absDelta > 0 ? '+' : '';

  return {
    current,
    previous,
    absDelta,
    percent,
    direction,
    isPositive,
    status: 'changed',
    label: lowerIsBetter
      ? `${absSign}${absDelta.toFixed(1)} pos (${sign}${percent.toFixed(1)}%)`
      : `${sign}${percent.toFixed(1)}%`,
    absLabel: `${absSign}${formatCompactDeltaNumber(absDelta, unit)} vs ${formatCompactBase(previous, unit)}`,
  };
}

function formatCompactDeltaNumber(val, unit) {
  if (unit === '%') return `${val.toFixed(1)}pp`;
  if (unit === 'pos') return `${val.toFixed(1)} pos`;
  if (unit === 's') return `${Math.round(val)}s`;
  return Math.round(val).toLocaleString('en-US');
}

function formatCompactBase(val, unit) {
  if (unit === '%') return `${val.toFixed(1)}%`;
  if (unit === 'pos') return `#${val.toFixed(1)}`;
  if (unit === 's') return formatDuration(val);
  return Math.round(val).toLocaleString('en-US');
}

/**
 * Formats seconds into human-readable duration (e.g. "56s", "2m 14s").
 * @param {number} rawSeconds
 * @returns {string}
 */
export function formatDuration(rawSeconds) {
  const secs = Math.max(0, Math.round(Number(rawSeconds) || 0));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins < 60) return `${mins}m ${rem}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

/**
 * Formats a 0..1 ratio into a percentage string (e.g. 0.0414 -> "4.1%").
 * @param {number} ratio
 * @param {number} [decimals=1]
 * @returns {string}
 */
export function formatRatioPercent(ratio, decimals = 1) {
  const num = Number(ratio);
  if (!Number.isFinite(num)) return '0.0%';
  return `${(num * 100).toFixed(decimals)}%`;
}

/**
 * Normalizes real GA4 dimension breakdown rows into chart/legend items whose
 * counts truthfully sum to the total sessions returned by GA4.
 *
 * @param {Array<{ name: string, sessions: number, users?: number }>} rows
 * @param {number} [maxSlices=5]
 * @returns {{ totalSessions: number, items: Array<{ name: string, sessions: number, users: number, percentage: number, color: string }> }}
 */
export function normalizeBreakdownRows(rows, maxSlices = 5) {
  const valid = (Array.isArray(rows) ? rows : [])
    .map((r) => ({
      name: String(r.name || '(not set)').trim() || '(not set)',
      sessions: Math.max(0, Math.round(Number(r.sessions) || 0)),
      users: Math.max(0, Math.round(Number(r.users) || 0)),
    }))
    .filter((r) => r.sessions > 0 || r.users > 0)
    .sort((a, b) => b.sessions - a.sessions || b.users - a.users);

  const totalSessions = valid.reduce((sum, r) => sum + r.sessions, 0);
  if (valid.length === 0 || totalSessions === 0) {
    return { totalSessions: 0, items: [] };
  }

  let grouped = valid;
  if (valid.length > maxSlices) {
    const top = valid.slice(0, maxSlices - 1);
    const rest = valid.slice(maxSlices - 1);
    const otherSessions = rest.reduce((s, r) => s + r.sessions, 0);
    const otherUsers = rest.reduce((s, r) => s + r.users, 0);
    grouped = [...top, { name: 'Other', sessions: otherSessions, users: otherUsers }];
  }

  const items = grouped.map((row, idx) => ({
    name: row.name,
    sessions: row.sessions,
    users: row.users,
    percentage: Math.round((row.sessions / totalSessions) * 1000) / 10,
    color: BREAKDOWN_PALETTE[idx % BREAKDOWN_PALETTE.length],
  }));

  return { totalSessions, items };
}

/**
 * Escapes a single CSV cell safely (RFC-4180 + spreadsheet formula-injection neutralization).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a complete CSV document string from header labels and row arrays.
 * @param {string[]} headers
 * @param {Array<Array<unknown>>} rows
 * @returns {string}
 */
export function buildCsvContent(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = (rows || []).map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}
