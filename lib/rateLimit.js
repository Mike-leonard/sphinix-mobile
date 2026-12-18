/**
 * Basic In-Memory Rate Limiter
 * 
 * NOTE: This works perfectly if you are hosting on a single VPS (Node.js). 
 * If you deploy to Vercel (Serverless/Edge), this memory map will reset frequently 
 * and won't be shared across serverless functions. For Vercel, you should replace this 
 * with @upstash/ratelimit and a Redis database.
 */

const rateLimitMap = new Map();

export function checkRateLimit(key, maxRequests, timeWindowMinutes) {
  const now = Date.now();
  const windowMs = timeWindowMinutes * 60 * 1000;

  // Cleanup expired entries using each record's own expiration timestamp
  for (const [entryKey, record] of rateLimitMap.entries()) {
    if (now > record.expiresAt) {
      rateLimitMap.delete(entryKey);
    }
  }

  const record = rateLimitMap.get(key);

  if (!record || now > record.expiresAt) {
    rateLimitMap.set(key, { count: 1, startTime: now, expiresAt: now + windowMs });
    return { success: true };
  }

  if (record.count >= maxRequests) {
    return { success: false, retryAfter: Math.max(0, record.expiresAt - now) };
  }

  record.count += 1;
  return { success: true };
}
