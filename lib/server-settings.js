import { unstable_cache } from 'next/cache';
import { getSettingsRow } from '@/queries/settings';
import { defaultSettings } from '@/config/default-settings';
import { deepMerge, getEnvKeyAvailability, ENV_VAR_NAMES } from '@/lib/settings-helpers';

/**
 * Server-only cached loader for the full SiteSettings row merged with defaults.
 * NEVER expose the return value of this function directly to client components or public actions.
 */
export const getRawServerSettings = unstable_cache(
  async () => {
    try {
      const row = await getSettingsRow();
      if (!row) return defaultSettings;

      const mergedSettings = {};
      for (const category of Object.keys(defaultSettings)) {
        mergedSettings[category] = deepMerge(
          defaultSettings[category],
          row[category] || {}
        );
      }

      return {
        ...mergedSettings,
        version: row.version || 1,
        updatedAt: row.updatedAt,
      };
    } catch (error) {
      console.error('Error reading site settings from database:', error);
      return defaultSettings;
    }
  },
  ['site-settings'],
  { tags: ['site-settings'] }
);

/**
 * Masks a secret string so only its configured status and (when length > 4) last 4 chars are shown.
 */
export function maskSecret(value) {
  if (!value || typeof value !== 'string' || !value.trim()) {
    return { isConfigured: false, masked: '' };
  }
  const trimmed = value.trim();
  if (trimmed.length <= 4) {
    return { isConfigured: true, masked: '••••' };
  }
  return { isConfigured: true, masked: `••••${trimmed.slice(-4)}` };
}

/**
 * Returns true if a secret field value submitted from a form should be treated as
 * "unchanged" (empty or masked placeholder) rather than a new replacement secret.
 */
export function isPlaceholderOrEmptySecret(value) {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  return trimmed === '' || trimmed.startsWith('••••');
}

/**
 * Resolves the server-only Cloudflare Turnstile secret key.
 * Prefers non-public env vars (TURNSTILE_SECRET_KEY / TURNSTILE_SITE_SECRET),
 * with server-side fallback to legacy env name or DB setting until rotated.
 */
export function resolveTurnstileSecret(rawSettings) {
  const envVal =
    process.env.TURNSTILE_SECRET_KEY ||
    process.env.TURNSTILE_SITE_SECRET ||
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_SECRECT ||
    '';
  const dbVal = rawSettings?.recaptcha?.secretKey || '';
  return {
    secret: envVal || dbVal,
    source: envVal ? 'env' : dbVal ? 'database' : 'none',
  };
}

/**
 * Resolves the server-only AI provider API key for a given provider.
 */
export function resolveAiApiKey(rawSettings, providerOverride) {
  const provider = providerOverride || rawSettings?.ai?.provider || 'gemini';
  let envVal = '';
  if (provider === 'gemini') envVal = process.env.GEMINI_API_KEY || '';
  else if (provider === 'openai') envVal = process.env.CHAT_GPT_API_KEY || '';
  else if (provider === 'anthropic') envVal = process.env.CLAUDE_API_KEY || '';
  else if (provider === 'openrouter') envVal = process.env.OPEN_ROUTER_API_KEY || '';
  else if (provider === 'kilo') envVal = process.env.KILO_CODE_API_KEY || '';
  else if (provider === 'ollama') envVal = process.env.OLLAMA_API_KEY || '';

  const dbVal = rawSettings?.ai?.apiKey || '';
  return {
    apiKey: envVal || dbVal,
    source: envVal ? 'env' : dbVal ? 'database' : 'none',
  };
}

/**
 * Explicit allow-list DTO for public pages, root layout, and SettingsProvider.
 * Strictly strips all secrets, credentials, SMTP settings, security rules, and AI keys/prompts.
 */
export function toPublicSettings(rawSettings) {
  const s = rawSettings || defaultSettings;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || s.recaptcha?.siteKey || '';

  return {
    seo: {
      advanced: {
        generateSitemap: s.seo?.advanced?.generateSitemap ?? defaultSettings.seo.advanced.generateSitemap,
        robotsTxt: s.seo?.advanced?.robotsTxt ?? defaultSettings.seo.advanced.robotsTxt,
        globalStructuredData: s.seo?.advanced?.globalStructuredData ?? defaultSettings.seo.advanced.globalStructuredData,
        customMetaTags: s.seo?.advanced?.customMetaTags ?? defaultSettings.seo.advanced.customMetaTags,
      },
      home: { ...defaultSettings.seo.home, ...(s.seo?.home || {}) },
      phones: { ...defaultSettings.seo.phones, ...(s.seo?.phones || {}) },
      blogs: { ...defaultSettings.seo.blogs, ...(s.seo?.blogs || {}) },
      comparisons: { ...defaultSettings.seo.comparisons, ...(s.seo?.comparisons || {}) },
    },
    typography: deepMerge(defaultSettings.typography, s.typography || {}),
    appearance: deepMerge(defaultSettings.appearance, s.appearance || {}),
    analytics: {
      googleAnalyticsId: s.analytics?.googleAnalyticsId || '',
      googleSearchConsoleId: s.analytics?.googleSearchConsoleId || '',
      enableVisitorStats: s.analytics?.enableVisitorStats ?? true,
    },
    advertisements: deepMerge(defaultSettings.advertisements, s.advertisements || {}),
    comments: deepMerge(defaultSettings.comments, s.comments || {}),
    localization: deepMerge(defaultSettings.localization, s.localization || {}),
    maintenance: deepMerge(defaultSettings.maintenance, s.maintenance || {}),
    socialMedia: deepMerge(defaultSettings.socialMedia, s.socialMedia || {}),
    media: deepMerge(defaultSettings.media, s.media || {}),
    recaptcha: {
      enabled: Boolean(s.recaptcha?.enabled),
      siteKey,
    },
    version: s.version || 1,
    updatedAt: s.updatedAt,
  };
}

/**
 * Admin-only DTO for dashboard configuration forms.
 * Never sends raw secret values back to the browser — returns configured flags + masked last 4 chars.
 */
export function toAdminSettings(rawSettings) {
  const s = rawSettings || defaultSettings;
  const envKeysAvailable = getEnvKeyAvailability();
  const activeProvider = s.ai?.provider || 'gemini';
  const isEnvConfigured = envKeysAvailable[activeProvider] || false;
  const envVarName = ENV_VAR_NAMES[activeProvider] || null;

  const aiResolved = resolveAiApiKey(s, activeProvider);
  const aiMask = maskSecret(aiResolved.apiKey);

  const turnstileResolved = resolveTurnstileSecret(s);
  const turnstileMask = maskSecret(turnstileResolved.secret);

  const smtpEnvPass = process.env.SMTP_PASS || '';
  const smtpDbPass = s.smtp?.pass || '';
  const smtpResolvedPass = smtpEnvPass || smtpDbPass;
  const smtpMask = maskSecret(smtpResolvedPass);

  return {
    ...toPublicSettings(s),
    security: deepMerge(defaultSettings.security, s.security || {}),
    backups: deepMerge(defaultSettings.backups, s.backups || {}),
    ai: {
      enableAiFeatures: s.ai?.enableAiFeatures ?? true,
      provider: activeProvider,
      model: s.ai?.model || defaultSettings.ai.model,
      apiKey: '',
      apiKeyConfigured: aiMask.isConfigured,
      apiKeyMasked: aiMask.masked,
      apiKeySource: aiResolved.source,
      temperature: s.ai?.temperature ?? defaultSettings.ai.temperature,
      systemPrompt: s.ai?.systemPrompt ?? defaultSettings.ai.systemPrompt,
      envKeysAvailable,
      isEnvConfigured,
      envVarName,
    },
    recaptcha: {
      enabled: Boolean(s.recaptcha?.enabled),
      siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || s.recaptcha?.siteKey || '',
      secretKey: '',
      secretKeyConfigured: turnstileMask.isConfigured,
      secretKeyMasked: turnstileMask.masked,
      secretKeySource: turnstileResolved.source,
    },
    smtp: {
      host: process.env.SMTP_HOST || s.smtp?.host || 'smtp.gmail.com',
      port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : (s.smtp?.port || 587),
      user: process.env.SMTP_USER || s.smtp?.user || '',
      pass: '',
      passConfigured: smtpMask.isConfigured,
      passMasked: smtpMask.masked,
      passSource: smtpEnvPass ? 'env' : smtpDbPass ? 'database' : 'none',
      from: process.env.SMTP_FROM || s.smtp?.from || '',
      receiverEmail: process.env.CONTACT_RECEIVER_EMAIL || s.smtp?.receiverEmail || '',
    },
  };
}

/**
 * Server-only helper returning full resolved AI settings (including real API key) for server execution.
 */
export async function getServerAiConfig() {
  const raw = await getRawServerSettings();
  const provider = raw.ai?.provider || 'gemini';
  const { apiKey } = resolveAiApiKey(raw, provider);
  return {
    enableAiFeatures: raw.ai?.enableAiFeatures ?? true,
    provider,
    model: raw.ai?.model || defaultSettings.ai.model,
    apiKey,
    temperature: raw.ai?.temperature ?? defaultSettings.ai.temperature,
    systemPrompt: raw.ai?.systemPrompt || defaultSettings.ai.systemPrompt,
  };
}

/**
 * Server-only helper returning full resolved SMTP config (including real password) for server mailer.
 * Safe for public contact form delivery because it runs strictly on the server and never serializes to clients.
 */
export async function getServerSmtpConfig() {
  const raw = await getRawServerSettings();
  return {
    host: process.env.SMTP_HOST || raw.smtp?.host || 'smtp.gmail.com',
    port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : (raw.smtp?.port || 587),
    user: process.env.SMTP_USER || raw.smtp?.user || '',
    pass: process.env.SMTP_PASS || raw.smtp?.pass || '',
    from: process.env.SMTP_FROM || raw.smtp?.from || '',
    receiverEmail: process.env.CONTACT_RECEIVER_EMAIL || raw.smtp?.receiverEmail || '',
  };
}

/**
 * Server-only helper returning the resolved Cloudflare Turnstile secret key.
 */
export async function getServerTurnstileSecret() {
  const raw = await getRawServerSettings();
  return resolveTurnstileSecret(raw).secret;
}
