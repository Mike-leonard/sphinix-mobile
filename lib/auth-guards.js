import { verifySession } from '@/actions/auth';
import { checkRateLimit } from '@/lib/rateLimit';

export class AuthorizationError extends Error {
  constructor(message = 'Unauthorized. Insufficient permissions.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export const ROLE_GROUPS = {
  ADMIN_ONLY: ['Admin'],
  ADMIN_OR_MODERATOR: ['Admin', 'Moderator'],
  EDITORIAL: ['Admin', 'Moderator', 'ContentWriter'],
};

/**
 * Checks whether a session user object holds one of the allowed roles.
 * Strictly requires a non-null object with a string `role` property (rejects booleans/primitives).
 *
 * @param {object|null|undefined} user
 * @param {string[]} allowedRoles
 * @returns {boolean}
 */
export function hasAllowedRole(user, allowedRoles = ROLE_GROUPS.EDITORIAL) {
  if (!user || typeof user !== 'object' || typeof user.role !== 'string') {
    return false;
  }
  const normalizedRole = user.role.trim().toLowerCase();
  if (!normalizedRole) return false;

  const allowedSet = new Set(
    (allowedRoles || []).map((role) => String(role).trim().toLowerCase())
  );
  return allowedSet.has(normalizedRole);
}

/**
 * Verifies the active server session and enforces that the caller holds one of `allowedRoles`.
 * Throws an AuthorizationError when unauthenticated or lacking required privileges.
 *
 * @param {string[]} [allowedRoles=ROLE_GROUPS.EDITORIAL]
 * @param {string} [errorMessage]
 * @returns {Promise<{ id: string, email?: string, name?: string, role: string }>}
 */
export async function requireRole(allowedRoles = ROLE_GROUPS.EDITORIAL, errorMessage) {
  const user = await verifySession();
  if (!hasAllowedRole(user, allowedRoles)) {
    throw new AuthorizationError(errorMessage || 'Unauthorized. Insufficient permissions.');
  }
  return user;
}

/**
 * Enforces an editorial role AND per-user rate limit on expensive AI/scraping server actions.
 *
 * @param {string} bucket - Logical bucket name (e.g. 'ai-blog', 'ai-device', 'ai-seo')
 * @param {number} [maxRequests=30]
 * @param {number} [windowMinutes=10]
 */
export async function requireAiAccess(bucket = 'ai', maxRequests = 30, windowMinutes = 10) {
  const user = await requireRole(
    ROLE_GROUPS.EDITORIAL,
    'Unauthorized. Editorial permissions required to use AI tools.'
  );

  const key = `ai:${bucket}:${user.id || user.email || 'staff'}`;
  const rateCheck = checkRateLimit(key, maxRequests, windowMinutes);
  if (!rateCheck.success) {
    throw new Error('AI rate limit exceeded. Please wait a few minutes before trying again.');
  }

  return user;
}
