'use server';

import { headers } from 'next/headers';
import { sendSupportEmail } from '@/lib/mail/smtp';
import { checkRateLimit } from '@/lib/rateLimit';
import { verifyTurnstileToken } from '@/lib/security/turnstile';

/**
 * Extracts the client IP address from reverse-proxy / Cloudflare headers.
 */
async function getClientIp() {
  try {
    const headerList = await headers();
    const cfIp = headerList.get('cf-connecting-ip');
    if (cfIp) return cfIp.trim();

    const forwarded = headerList.get('x-forwarded-for');
    if (forwarded) {
      const first = forwarded.split(',')[0]?.trim();
      if (first) return first;
    }

    const realIp = headerList.get('x-real-ip');
    if (realIp) return realIp.trim();
  } catch {
    // Non-request context fallback
  }
  return 'unknown';
}

/**
 * -----------------------------------------------------------------------------
 * CONTACT ACTION: submitContactForm
 * -----------------------------------------------------------------------------
 * @description Validates, IP-rate-limits, verifies Cloudflare Turnstile server-side,
 *              and dispatches customer support messages via SMTP mailer.
 * @where Called by: `app/(main)/contact-support/_components/ContactForm.jsx`
 * @security IP rate-limited (max 5/10 min) + server-side Turnstile siteverify + honest SMTP error reporting.
 * @param {object} formData - { name, email, subject, category, message, turnstileToken }
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export async function submitContactForm(formData) {
  try {
    const { name, email, subject, category, message, turnstileToken } = formData || {};

    if (!name || !email || !message) {
      return { success: false, message: 'Please fill in all required fields.' };
    }

    const trimmedName = String(name).trim();
    const trimmedEmail = String(email).trim();
    const trimmedSubject = subject ? String(subject).trim() : '';
    const trimmedCategory = category ? String(category).trim() : 'General Enquiry';
    const trimmedMessage = String(message).trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      return { success: false, message: 'Please fill in all required fields.' };
    }

    if (trimmedName.length > 120 || trimmedEmail.length > 254 || trimmedSubject.length > 200 || trimmedMessage.length > 5000) {
      return { success: false, message: 'One or more fields exceed the maximum allowed length.' };
    }

    if (!turnstileToken) {
      return { success: false, message: 'Captcha verification failed. Please complete the captcha.' };
    }

    // Basic email format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return { success: false, message: 'Please provide a valid email address.' };
    }

    // Rate limiting by client IP (max 5 contact requests per 10 minutes per IP)
    const clientIp = await getClientIp();
    const limitResult = checkRateLimit(`contact-ip:${clientIp}`, 5, 10);
    if (!limitResult.success) {
      return { success: false, message: 'Too many submissions. Please wait a few minutes before trying again.' };
    }

    // Verify Cloudflare Turnstile token server-side
    const captchaCheck = await verifyTurnstileToken(turnstileToken, clientIp);
    if (!captchaCheck.success) {
      return { success: false, message: 'Captcha verification failed. Please refresh and try again.' };
    }

    // Deliver email via SMTP; surface failures so messages are never silently dropped
    try {
      await sendSupportEmail({
        name: trimmedName,
        email: trimmedEmail,
        category: trimmedCategory,
        subject: trimmedSubject,
        message: trimmedMessage,
      });
    } catch (smtpError) {
      console.error('[CONTACT SUPPORT] SMTP delivery failed:', smtpError?.code || smtpError?.message || 'Unknown error');
      return {
        success: false,
        message: 'Unable to send your message right now. Please try again later.',
      };
    }

    return { success: true, message: 'Thank you! Your support ticket has been submitted.' };
  } catch (error) {
    console.error('Contact submission error:', error?.message || error);
    return { success: false, message: 'An unexpected error occurred. Please try again later.' };
  }
}
