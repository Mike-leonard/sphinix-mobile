/**
 * Lightweight dev-mode (or DEBUG_DB_EGRESS=true) PostgreSQL query egress logger.
 * Reports query label, row count, approximate wire payload size in KB, and latency.
 * Zero overhead in production unless DEBUG_DB_EGRESS='true'.
 */

function isLoggingEnabled() {
  return process.env.DEBUG_DB_EGRESS === 'true' || process.env.NODE_ENV === 'development';
}

/**
 * Estimates serialized byte size of a query result safely.
 * @param {unknown} data
 * @returns {number}
 */
export function estimatePayloadBytes(data) {
  if (data === null || data === undefined) return 0;
  try {
    return Buffer.byteLength(JSON.stringify(data), 'utf8');
  } catch {
    return 0;
  }
}

/**
 * Logs approximate egress size and row count for a query when in dev/debug mode.
 *
 * @param {string} label - Route or query identifier (e.g. 'devices:catalog', 'devices:brandCounts')
 * @param {unknown} result - Query result payload
 * @param {number} [startTimeMs] - Optional `Date.now()` start timestamp
 * @returns {{ rows: number, bytes: number, kb: number }}
 */
export function logQueryEgress(label, result, startTimeMs) {
  const rows = Array.isArray(result) ? result.length : result ? 1 : 0;
  if (!isLoggingEnabled()) {
    return { rows, bytes: 0, kb: 0 };
  }

  const bytes = estimatePayloadBytes(result);
  const kb = Math.round((bytes / 1024) * 100) / 100;
  const elapsed = typeof startTimeMs === 'number' ? ` | ${Date.now() - startTimeMs}ms` : '';
  console.info(`[DB Egress] ${label} | rows=${rows} | ~${kb} KB${elapsed}`);
  return { rows, bytes, kb };
}
