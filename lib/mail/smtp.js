import nodemailer from 'nodemailer';
import { getServerSmtpConfig } from '@/lib/server-settings';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderNewlines(str) {
  return String(str ?? '').replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Creates and returns a Nodemailer transporter instance using SMTP settings
 */
export function getSmtpTransporter(smtpConfig = {}) {
  const host = smtpConfig.host || process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(smtpConfig.port || process.env.SMTP_PORT || '587', 10);
  const user = smtpConfig.user || process.env.SMTP_USER || '';
  const pass = smtpConfig.pass || process.env.SMTP_PASS || '';

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // true for 465, false for other ports
    auth: user && pass ? { user, pass } : undefined,
  });
}

/**
 * Sends a formatted support ticket email via SMTP
 */
export async function sendSupportEmail({ name, email, category, subject, message }) {
  const smtpConfig = await getServerSmtpConfig();

  if (!smtpConfig.host || !smtpConfig.user || !smtpConfig.pass) {
    throw new Error('SMTP mail transport is not configured.');
  }

  const transporter = getSmtpTransporter(smtpConfig);

  const receiverEmail =
    smtpConfig.receiverEmail ||
    process.env.CONTACT_RECEIVER_EMAIL ||
    smtpConfig.user ||
    process.env.SMTP_USER;

  const defaultFrom = `"Sphinix Mobile Support" <${smtpConfig.user || process.env.SMTP_USER || 'noreply@sphinix-mobile.com'}>`;
  const fromAddress = smtpConfig.from || process.env.SMTP_FROM || defaultFrom;

  const safeHeaderName = stripHeaderNewlines(name).replace(/"/g, '');
  const safeHeaderEmail = stripHeaderNewlines(email);
  const safeHeaderCategory = stripHeaderNewlines(category || 'General Enquiry');
  const safeHeaderSubject = stripHeaderNewlines(subject || 'New Contact Inquiry');

  const emailSubject = `[Support Desk - ${safeHeaderCategory}] ${safeHeaderSubject}`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
      <div style="background-color: #4f46e5; padding: 16px; border-radius: 8px; text-align: center; color: #ffffff;">
        <h2 style="margin: 0; font-size: 20px;">Sphinix Mobile Support Desk</h2>
      </div>
      <div style="padding: 20px 0; color: #334155; line-height: 1.6;">
        <p style="font-size: 14px;"><strong>From:</strong> ${escapeHtml(name)} (&lt;${escapeHtml(email)}&gt;)</p>
        <p style="font-size: 14px;"><strong>Category:</strong> ${escapeHtml(category || 'General Enquiry')}</p>
        <p style="font-size: 14px;"><strong>Subject:</strong> ${escapeHtml(subject || 'N/A')}</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 14px; font-weight: bold; margin-bottom: 8px;">Message:</p>
        <div style="background-color: #f8fafc; padding: 16px; border-left: 4px solid #4f46e5; border-radius: 4px; font-size: 14px; white-space: pre-wrap;">${escapeHtml(message)}</div>
      </div>
      <div style="font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 12px;">
        Sent automatically from Sphinix Mobile Contact Support Form
      </div>
    </div>
  `;

  const mailOptions = {
    from: fromAddress,
    to: receiverEmail,
    replyTo: `"${safeHeaderName}" <${safeHeaderEmail}>`,
    subject: emailSubject,
    html: htmlContent,
  };

  return await transporter.sendMail(mailOptions);
}
