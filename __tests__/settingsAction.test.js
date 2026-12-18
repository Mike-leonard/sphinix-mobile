// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getSettings, getResolvedSettings, updateSettings } from '@/actions/settings';
import { verifySession } from '@/actions/auth';
import * as settingsQuery from '@/queries/settings';

vi.mock('@/queries/settings', () => ({
  getSettingsRow: vi.fn(),
  updateSettingsRow: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn) => fn,
}));

vi.mock('@/actions/auth', () => ({
  verifySession: vi.fn().mockResolvedValue({ id: 'admin-1', role: 'Admin' }),
}));

describe('Settings Actions (Issues 2 & 11)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifySession.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
  });

  it('getSettings merges new default advanced SEO structure into older settings data from DB', async () => {
    const olderSettingsData = {
      seo: {
        home: { title: 'Old Title' },
        phones: {},
      },
    };

    vi.spyOn(settingsQuery, 'getSettingsRow').mockResolvedValue(olderSettingsData);

    const settings = await getSettings();

    expect(settings.seo.home.title).toBe('Old Title');
    expect(settings.seo.advanced).toBeDefined();
    expect(settings.seo.advanced.generateSitemap).toBe(true);
    expect(settings.seo.home.keywords).toBe(
      'smartphone reviews, mobile specifications, phone comparisons, tech blog, latest phones, Sphinix Mobile'
    );
  });

  it('getSettings strips all stored secrets and private sections (explicit allow-list DTO)', async () => {
    vi.spyOn(settingsQuery, 'getSettingsRow').mockResolvedValue({
      ai: { enableAiFeatures: true, provider: 'openai', apiKey: 'sk-super-secret-1234', systemPrompt: 'Secret prompt' },
      recaptcha: { enabled: true, siteKey: 'public-site-key', secretKey: 'cf-turnstile-secret-9999' },
      smtp: { host: 'smtp.example.com', port: 587, user: 'mailer@example.com', pass: 'smtp-app-pass-5678' },
      security: { ipWhitelist: ['10.0.0.1'], ipBlacklist: ['1.2.3.4'] },
      backups: { automaticBackups: true },
    });

    const publicSettings = await getSettings();

    // Must never contain secrets or private sections
    expect(publicSettings.ai).toBeUndefined();
    expect(publicSettings.smtp).toBeUndefined();
    expect(publicSettings.security).toBeUndefined();
    expect(publicSettings.backups).toBeUndefined();
    expect(publicSettings.recaptcha.secretKey).toBeUndefined();
    expect(publicSettings.recaptcha.siteKey).toBeTruthy();

    // Double check serialized JSON does not contain any secret strings
    const serialized = JSON.stringify(publicSettings);
    expect(serialized).not.toContain('sk-super-secret-1234');
    expect(serialized).not.toContain('cf-turnstile-secret-9999');
    expect(serialized).not.toContain('smtp-app-pass-5678');
  });

  it('getResolvedSettings blocks Moderators, ContentWriters, and Normal users', async () => {
    for (const role of ['Moderator', 'ContentWriter', 'Normal']) {
      verifySession.mockResolvedValue({ id: 'u-1', role });
      await expect(getResolvedSettings()).rejects.toThrow(/Unauthorized/i);
    }
    verifySession.mockResolvedValue(null);
    await expect(getResolvedSettings()).rejects.toThrow(/Unauthorized/i);
  });

  it('getResolvedSettings for Admin returns masked last-4 metadata and NEVER raw secrets', async () => {
    vi.spyOn(settingsQuery, 'getSettingsRow').mockResolvedValue({
      ai: { enableAiFeatures: true, provider: 'openai', apiKey: 'sk-super-secret-1234' },
      recaptcha: { enabled: true, siteKey: 'site-key', secretKey: 'cf-turnstile-secret-9999' },
      smtp: { host: 'smtp.example.com', port: 587, user: 'mailer', pass: 'smtp-app-pass-5678' },
    });

    const adminSettings = await getResolvedSettings();

    expect(adminSettings.ai.apiKey).toBe('');
    expect(adminSettings.ai.apiKeyConfigured).toBe(true);
    expect(adminSettings.ai.apiKeyMasked).toMatch(/^••••/);

    expect(adminSettings.recaptcha.secretKey).toBe('');
    expect(adminSettings.recaptcha.secretKeyConfigured).toBe(true);
    expect(adminSettings.recaptcha.secretKeyMasked).toMatch(/^••••/);

    expect(adminSettings.smtp.pass).toBe('');
    expect(adminSettings.smtp.passConfigured).toBe(true);
    expect(adminSettings.smtp.passMasked).toMatch(/^••••/);

    const serialized = JSON.stringify(adminSettings);
    expect(serialized).not.toContain('sk-super-secret-1234');
    expect(serialized).not.toContain('cf-turnstile-secret-9999');
    expect(serialized).not.toContain('smtp-app-pass-5678');
  });

  it('updateSettings blocks Moderator and preserves existing DB secrets when blank/masked values are submitted by Admin', async () => {
    vi.spyOn(settingsQuery, 'getSettingsRow').mockResolvedValue({
      ai: { provider: 'openai', apiKey: 'sk-existing-db-key' },
      recaptcha: { enabled: true, siteKey: 'site-key', secretKey: 'existing-turnstile-secret' },
      smtp: { host: 'smtp.example.com', port: 587, user: 'u', pass: 'existing-smtp-pass' },
    });
    vi.spyOn(settingsQuery, 'updateSettingsRow').mockResolvedValue({});

    // Moderator must be rejected
    verifySession.mockResolvedValue({ id: 'mod-1', role: 'Moderator' });
    const modRes = await updateSettings({ seo: { home: { title: 'Mod Edit' } } });
    expect(modRes.success).toBe(false);
    expect(settingsQuery.updateSettingsRow).not.toHaveBeenCalled();

    // Admin submitting empty/masked secret preserves existing secrets
    verifySession.mockResolvedValue({ id: 'admin-1', role: 'Admin' });
    const adminRes = await updateSettings({
      ai: { provider: 'openai', apiKey: '' },
      recaptcha: { enabled: true, siteKey: 'site-key', secretKey: '••••cret' },
      smtp: { host: 'smtp.new.com', port: 587, user: 'u', pass: '' },
    });

    expect(adminRes.success).toBe(true);
    expect(settingsQuery.updateSettingsRow).toHaveBeenCalledWith(
      expect.objectContaining({
        ai: expect.objectContaining({ apiKey: 'sk-existing-db-key' }),
        recaptcha: expect.objectContaining({ secretKey: 'existing-turnstile-secret' }),
        smtp: expect.objectContaining({ host: 'smtp.new.com', pass: 'existing-smtp-pass' }),
      })
    );

    // Admin providing explicit new secret replaces it
    const replaceRes = await updateSettings({
      smtp: { pass: 'brand-new-smtp-secret' },
    });
    expect(replaceRes.success).toBe(true);
    expect(settingsQuery.updateSettingsRow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        smtp: expect.objectContaining({ pass: 'brand-new-smtp-secret' }),
      })
    );
  });
});
