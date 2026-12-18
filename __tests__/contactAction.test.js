// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { submitContactForm } from '@/actions/contact';
import * as smtpModule from '@/lib/mail/smtp';
import * as rateLimitModule from '@/lib/rateLimit';
import * as turnstileModule from '@/lib/security/turnstile';

vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(
    new Headers({ 'cf-connecting-ip': '203.0.113.42' })
  ),
}));

vi.mock('@/lib/mail/smtp', () => ({
  sendSupportEmail: vi.fn(),
}));

vi.mock('@/lib/rateLimit', () => ({
  checkRateLimit: vi.fn(),
}));

vi.mock('@/lib/security/turnstile', () => ({
  verifyTurnstileToken: vi.fn(),
}));

describe('Contact Form Server Action (Issue 7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(rateLimitModule, 'checkRateLimit').mockReturnValue({ success: true });
    vi.spyOn(turnstileModule, 'verifyTurnstileToken').mockResolvedValue({ success: true });
  });

  it('fails if required fields are missing', async () => {
    const res = await submitContactForm({ name: '', email: 'test@example.com', message: '' });
    expect(res.success).toBe(false);
    expect(res.message).toContain('all required fields');
  });

  it('fails if captcha token is missing', async () => {
    const res = await submitContactForm({ name: 'John', email: 'test@example.com', message: 'Hello', turnstileToken: '' });
    expect(res.success).toBe(false);
    expect(res.message).toContain('Captcha verification failed');
  });

  it('fails if email address format is invalid', async () => {
    const res = await submitContactForm({ name: 'John', email: 'invalid-email', message: 'Hello', turnstileToken: 'token' });
    expect(res.success).toBe(false);
    expect(res.message).toContain('valid email address');
  });

  it('rate limits by client IP (not attacker-supplied email) so email rotation cannot bypass it', async () => {
    vi.spyOn(rateLimitModule, 'checkRateLimit').mockReturnValue({ success: false });

    const res = await submitContactForm({
      name: 'John',
      email: 'rotating-email-1@example.com',
      message: 'Hello',
      turnstileToken: 'token',
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('Too many submissions');
    expect(rateLimitModule.checkRateLimit).toHaveBeenCalledWith('contact-ip:203.0.113.42', 5, 10);
    expect(turnstileModule.verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it('verifies Turnstile token server-side and rejects invalid captcha tokens', async () => {
    vi.spyOn(turnstileModule, 'verifyTurnstileToken').mockResolvedValue({
      success: false,
      error: 'Captcha verification failed.',
    });

    const res = await submitContactForm({
      name: 'John',
      email: 'john@example.com',
      message: 'Hello',
      turnstileToken: 'forged-token',
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('Captcha verification failed');
    expect(turnstileModule.verifyTurnstileToken).toHaveBeenCalledWith('forged-token', '203.0.113.42');
    expect(smtpModule.sendSupportEmail).not.toHaveBeenCalled();
  });

  it('returns an error instead of silent success when SMTP delivery fails', async () => {
    vi.spyOn(smtpModule, 'sendSupportEmail').mockRejectedValue(new Error('SMTP connection refused'));

    const res = await submitContactForm({
      name: 'John Doe',
      email: 'john@example.com',
      subject: 'Urgent',
      category: 'Bug Report',
      message: 'Cannot login',
      turnstileToken: 'valid-token',
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('Unable to send your message');
  });

  it('successfully dispatches contact email via SMTP helper when captcha and rate limit pass', async () => {
    vi.spyOn(smtpModule, 'sendSupportEmail').mockResolvedValue({ messageId: '12345' });

    const res = await submitContactForm({
      name: 'John Doe',
      email: 'john@example.com',
      subject: 'Inquiry',
      category: 'General Enquiry',
      message: 'Test message body',
      turnstileToken: 'valid-token',
    });

    expect(res.success).toBe(true);
    expect(turnstileModule.verifyTurnstileToken).toHaveBeenCalledWith('valid-token', '203.0.113.42');
    expect(smtpModule.sendSupportEmail).toHaveBeenCalledWith({
      name: 'John Doe',
      email: 'john@example.com',
      category: 'General Enquiry',
      subject: 'Inquiry',
      message: 'Test message body',
    });
  });
});
