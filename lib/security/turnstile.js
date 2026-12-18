import { getServerTurnstileSecret } from '@/lib/server-settings';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 8_000;

/**
 * Verifies a Cloudflare Turnstile token server-side against Cloudflare's siteverify API.
 * Fails closed when the secret key is missing or the verification request fails.
 *
 * @param {string} token - Turnstile response token submitted by client
 * @param {string} [remoteIp] - Optional client IP address
 * @returns {Promise<{ success: boolean, error?: string, errorCodes?: string[] }>}
 */
export async function verifyTurnstileToken(token, remoteIp = '') {
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { success: false, error: 'Missing captcha token.' };
  }

  const secret = await getServerTurnstileSecret();
  if (!secret) {
    return { success: false, error: 'Captcha verification is not configured on the server.' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TURNSTILE_TIMEOUT_MS);

  try {
    const body = new URLSearchParams();
    body.set('secret', secret);
    body.set('response', token.trim());
    if (remoteIp && remoteIp !== 'unknown') {
      body.set('remoteip', remoteIp);
    }

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { success: false, error: 'Captcha verification service error.' };
    }

    const result = await response.json();
    if (result?.success === true) {
      return { success: true };
    }

    return {
      success: false,
      error: 'Captcha verification failed.',
      errorCodes: Array.isArray(result?.['error-codes']) ? result['error-codes'] : [],
    };
  } catch (error) {
    return {
      success: false,
      error: error?.name === 'AbortError' ? 'Captcha verification timed out.' : 'Captcha verification request failed.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
