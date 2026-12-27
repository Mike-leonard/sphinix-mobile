'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, ROLE_GROUPS } from '@/lib/auth-guards';
import { CACHE_TAGS, safeRevalidateTags } from '@/lib/db/cache-tags';
import { getDeviceFiltersQuery, saveDeviceFiltersBatchQuery } from '@/queries/device-filters';

/**
 * -----------------------------------------------------------------------------
 * DEVICE FILTERS ACTION: getDeviceFilters
 * -----------------------------------------------------------------------------
 * @description Public action: fetches configured search filter rules (e.g. price range, RAM size, battery capacity filters).
 * @why Renders the sidebar filter options on public phone catalog pages and admin filter settings.
 * @where Called by: `app/(main)/phones/page.js`, `app/dashboard/phones/filters/page.js`
 * @security Public read access.
 * @returns {Promise<Array>} Array of filter group objects with allowed options.
 */
export async function getDeviceFilters() {
  try {
    return await getDeviceFiltersQuery();
  } catch (error) {
    console.error('Error fetching device filters from database:', error);
    return [];
  }
}

/**
 * -----------------------------------------------------------------------------
 * DEVICE FILTERS ACTION: saveDeviceFilters
 * -----------------------------------------------------------------------------
 * @description Admin action: saves updated filter configuration rules into PostgreSQL in a batch operation.
 * @why Allows admins to customize which spec attributes appear as sidebar search filters on the catalog.
 * @where Called by: `app/dashboard/phones/filters/_components/FiltersManager.jsx`
 * @security Restricted to authenticated admin sessions (`verifySession()`).
 * @param {Array<object>} filters - Batch list of filter definitions.
 * @returns {Promise<{ success: boolean, message?: string, error?: string }>}
 */
export async function saveDeviceFilters(filters) {
  try {
    const user = await requireRole(
      ROLE_GROUPS.EDITORIAL,
      'Unauthorized. Admin, Moderator, or ContentWriter access required.'
    );

    if (!Array.isArray(filters)) {
      return { success: false, error: 'Invalid filters payload' };
    }

    // Server-side enforcement for ContentWriter: can add new filters or add/modify filter terms,
    // but cannot delete, rename, change attributeSlug, or reorder existing filters.
    if (user.role.trim().toLowerCase() === 'contentwriter') {
      const existingFilters = await getDeviceFiltersQuery();
      const incomingById = new Map(filters.map((f, idx) => [f.id, { filter: f, index: idx }]));
      let lastSeenIndex = -1;

      for (const existing of existingFilters || []) {
        const match = incomingById.get(existing.id);
        if (!match) {
          return { success: false, error: 'Unauthorized. ContentWriters cannot delete filters.' };
        }
        if (match.index < lastSeenIndex) {
          return { success: false, error: 'Unauthorized. ContentWriters cannot reorder filters.' };
        }
        lastSeenIndex = match.index;
        if (match.filter.title !== existing.title || match.filter.attributeSlug !== existing.attributeSlug) {
          return { success: false, error: 'Unauthorized. ContentWriters cannot rename filters.' };
        }
      }
    }

    await saveDeviceFiltersBatchQuery(filters);
    
    revalidatePath('/dashboard/phones');
    revalidatePath('/dashboard/phones/filters');
    revalidatePath('/phones');
    safeRevalidateTags(CACHE_TAGS.FILTERS);
    
    return { success: true, message: 'Filters saved successfully to database' };
  } catch (error) {
    if (error?.name === 'AuthorizationError') return { success: false, error: error.message };
    console.error('Error saving filters to database:', error);
    return { success: false, error: 'Failed to save filters' };
  }
}
