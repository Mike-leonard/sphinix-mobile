// @vitest-environment node
import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  loginAction,
  registerAction,
  forgotPasswordAction,
  resetPasswordAction,
} from '../actions/auth';
import { createClient } from '@/lib/supabase/server';

// Mock dependencies
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));
vi.mock('@/queries/users', () => ({
  getUserById: vi.fn(),
  createUser: vi.fn(),
  verifyUserEmail: vi.fn(),
}));

describe('Auth Server Actions (Issues 3 & 4)', () => {
  let mockSupabase;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.ALLOW_E2E_CAPTCHA_BYPASS;
    delete process.env.E2E_CAPTCHA_BYPASS_SECRET;

    mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } }, error: null }),
        signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }),
        getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
        updateUser: vi.fn().mockResolvedValue({ error: null }),
      },
    };

    createClient.mockResolvedValue(mockSupabase);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('Issue 3: /api/test route removed', () => {
    it('does not expose app/api/test/route.js', () => {
      const testRoutePath = path.resolve(process.cwd(), 'app/api/test/route.js');
      expect(fs.existsSync(testRoutePath)).toBe(false);
    });
  });

  describe('Issue 4: Turnstile bypass token hardening', () => {
    it('never bypasses captcha with literal e2e-bypass-token on login, register, or forgotPassword', async () => {
      await loginAction('a@example.com', 'secret', 'e2e-bypass-token');
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'secret',
        options: { captchaToken: 'e2e-bypass-token' },
      });

      await registerAction('a@example.com', 'secret', 'Alice', 'e2e-bypass-token');
      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'secret',
        options: { data: { full_name: 'Alice' }, captchaToken: 'e2e-bypass-token' },
      });

      await forgotPasswordAction('a@example.com', 'e2e-bypass-token');
      expect(mockSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('a@example.com', {
        redirectTo: expect.any(String),
        captchaToken: 'e2e-bypass-token',
      });
    });

    it('never bypasses captcha in production even if bypass env flags are set', async () => {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_E2E_CAPTCHA_BYPASS = 'true';
      process.env.E2E_CAPTCHA_BYPASS_SECRET = 'super-secret-e2e';

      await loginAction('a@example.com', 'secret', 'super-secret-e2e');
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'secret',
        options: { captchaToken: 'super-secret-e2e' },
      });
    });

    it('allows E2E bypass only in non-production when flag and server secret both match', async () => {
      process.env.NODE_ENV = 'test';
      process.env.ALLOW_E2E_CAPTCHA_BYPASS = 'true';
      process.env.E2E_CAPTCHA_BYPASS_SECRET = 'super-secret-e2e';

      await loginAction('a@example.com', 'secret', 'super-secret-e2e');
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'a@example.com',
        password: 'secret',
        options: undefined,
      });

      // Wrong token still passes captchaToken to Supabase
      await loginAction('a@example.com', 'secret', 'wrong-secret-val');
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenLastCalledWith({
        email: 'a@example.com',
        password: 'secret',
        options: { captchaToken: 'wrong-secret-val' },
      });
    });
  });

  describe('forgotPasswordAction', () => {
    it('returns error if turnstileToken is missing', async () => {
      const result = await forgotPasswordAction('test@example.com', null);

      expect(result).toEqual({ success: false, message: 'Please complete the captcha verification' });
      expect(createClient).not.toHaveBeenCalled();
    });

    it('returns success when supabase resetPasswordForEmail succeeds', async () => {
      mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });

      const result = await forgotPasswordAction('test@example.com', 'valid-token');

      expect(createClient).toHaveBeenCalled();
      expect(mockSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('test@example.com', {
        redirectTo: expect.any(String),
        captchaToken: 'valid-token',
      });
      expect(result).toEqual({ success: true, message: 'Password reset email sent! Please check your inbox.' });
    });

    it('returns error when supabase resetPasswordForEmail fails', async () => {
      mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({ error: { message: 'User not found' } });

      const result = await forgotPasswordAction('invalid@example.com', 'valid-token');

      expect(result).toEqual({ success: false, message: 'User not found' });
    });
  });

  describe('resetPasswordAction', () => {
    it('returns success when supabase updateUser succeeds', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ error: null });

      const result = await resetPasswordAction('newPassword123!');

      expect(createClient).toHaveBeenCalled();
      expect(mockSupabase.auth.updateUser).toHaveBeenCalledWith({ password: 'newPassword123!' });
      expect(result).toEqual({ success: true, message: 'Password successfully updated!' });
    });

    it('returns error when supabase updateUser fails', async () => {
      mockSupabase.auth.updateUser.mockResolvedValue({ error: { message: 'Weak password' } });

      const result = await resetPasswordAction('weak');

      expect(result).toEqual({ success: false, message: 'Weak password' });
    });
  });
});
