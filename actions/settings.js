'use server';

import { revalidateTag, revalidatePath } from 'next/cache';
import { requireRole, ROLE_GROUPS } from '@/lib/auth-guards';
import { updateSettingsRow } from '@/queries/settings';
import { defaultSettings } from '@/config/default-settings';
import { deepMerge } from '@/lib/settings-helpers';
import {
  getRawServerSettings,
  toPublicSettings,
  toAdminSettings,
  isPlaceholderOrEmptySecret,
} from '@/lib/server-settings';

/**
 * -----------------------------------------------------------------------------
 * SETTINGS ACTION: getSettings
 * -----------------------------------------------------------------------------
 * @description Public action: fetches the explicit allow-list public site settings DTO
 *              (SEO, Theme, Typography, Layout, Ads, Analytics IDs, Turnstile siteKey).
 * @why Provides global site configuration to root layouts, contexts, and public pages
 *      without ever exposing secrets (`ai.apiKey`, `recaptcha.secretKey`, `smtp.pass`, etc.).
 * @where Called by: `context/SettingsContext.jsx`, `app/layout.js`, public pages.
 * @security Public read access (strict allow-list; zero secrets).
 * @returns {Promise<object>} Public site settings DTO.
 */
export async function getSettings() {
  const rawSettings = await getRawServerSettings();
  return toPublicSettings(rawSettings);
}

/**
 * -----------------------------------------------------------------------------
 * SETTINGS ACTION: getResolvedSettings
 * -----------------------------------------------------------------------------
 * @description Admin-only action: returns full dashboard settings with masked secret metadata
 *              (`*Configured`, `*Masked`, `*Source`). Raw secret strings are never returned to the browser.
 * @why Populates administrative configuration forms in the dashboard safely.
 * @where Called by: `app/dashboard/settings/ai-configuration`, `security`, `smtp-email`.
 * @security Restricted strictly to Admin role (`requireRole(ROLE_GROUPS.ADMIN_ONLY)`).
 * @returns {Promise<object>} Admin settings DTO with masked secrets.
 */
export async function getResolvedSettings() {
  await requireRole(ROLE_GROUPS.ADMIN_ONLY, 'Unauthorized. Admin access required.');
  const rawSettings = await getRawServerSettings();
  return toAdminSettings(rawSettings);
}

/**
 * -----------------------------------------------------------------------------
 * SETTINGS ACTION: updateSettings
 * -----------------------------------------------------------------------------
 * @description Admin-only action: updates site settings in PostgreSQL and invalidates cache.
 *              Preserves stored secrets (`ai.apiKey`, `recaptcha.secretKey`, `smtp.pass`) when
 *              incoming form fields are blank or contain masked placeholders (`••••...`).
 * @why Saves updated settings categories safely without accidental secret erasure.
 * @where Called by: Dashboard settings forms and section helper actions below.
 * @security Restricted strictly to Admin role (`requireRole(ROLE_GROUPS.ADMIN_ONLY)`).
 * @param {object} newSettings - Object containing section payload to update.
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function updateSettings(newSettings) {
  try {
    await requireRole(ROLE_GROUPS.ADMIN_ONLY, 'Unauthorized. Admin access required.');

    if (!newSettings || typeof newSettings !== 'object') {
      return { success: false, error: 'Invalid settings payload.' };
    }

    const currentSettings = await getRawServerSettings();
    const updatePayload = {};

    for (const key of Object.keys(newSettings)) {
      if (key in defaultSettings) {
        const incomingVal = newSettings[key];
        if (typeof incomingVal === 'object' && incomingVal !== null && !Array.isArray(incomingVal)) {
          const sanitizedIncoming = { ...incomingVal };

          // Never overwrite existing stored secrets with blank or masked placeholders
          if (key === 'ai' && isPlaceholderOrEmptySecret(sanitizedIncoming.apiKey)) {
            delete sanitizedIncoming.apiKey;
          }
          if (key === 'recaptcha' && isPlaceholderOrEmptySecret(sanitizedIncoming.secretKey)) {
            delete sanitizedIncoming.secretKey;
          }
          if (key === 'smtp' && isPlaceholderOrEmptySecret(sanitizedIncoming.pass)) {
            delete sanitizedIncoming.pass;
          }

          const baseSection = deepMerge(defaultSettings[key], currentSettings[key] || {});
          updatePayload[key] = deepMerge(baseSection, sanitizedIncoming);
        } else {
          updatePayload[key] = incomingVal;
        }
      }
    }

    await updateSettingsRow(updatePayload);

    try {
      revalidateTag('site-settings');
      revalidatePath('/', 'layout');
    } catch (e) {
      // Ignore cache revalidation errors during non-request contexts
    }

    return { success: true };
  } catch (error) {
    if (error?.name === 'AuthorizationError') {
      return { success: false, error: error.message };
    }
    console.error('Error saving site settings to database:', error);
    return { success: false, error: 'Failed to save settings.' };
  }
}

/** Modular Section Helper Actions */
export async function updateSeoSettings(seoData) {
  return await updateSettings({ seo: seoData });
}

export async function updateAppearanceSettings(appearanceData) {
  return await updateSettings({ appearance: appearanceData });
}

export async function updateAnalyticsSettings(analyticsData) {
  return await updateSettings({ analytics: analyticsData });
}

export async function updateAdvertisementSettings(advertisementData) {
  return await updateSettings({ advertisements: advertisementData });
}

export async function updateAiSettings(aiData) {
  return await updateSettings({ ai: aiData });
}

export async function updateSecuritySettings(securityData) {
  return await updateSettings({ security: securityData });
}

export async function updateMediaSettings(mediaData) {
  return await updateSettings({ media: mediaData });
}

export async function updateSmtpSettings(smtpData) {
  return await updateSettings({ smtp: smtpData });
}
