import nodemailer from 'nodemailer';
import { prisma } from './prisma.js';

export interface ActivationEmailInput {
  to: string;
  name: string;
  activationUrl: string;
  propertyLabel?: string;
}

export interface MailResult {
  sent: boolean;
  reason?: string;
}

async function readSmtpSettings(): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany({ where: { group: 'smtp' } });
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/**
 * Sends the account activation email using the SMTP settings configured under
 * Settings → SMTP & email alerts. Never throws: registration should succeed even
 * when email delivery is unavailable.
 */
export async function sendActivationEmail(input: ActivationEmailInput): Promise<MailResult> {
  const settings = await readSmtpSettings();

  if (settings.smtpEnabled !== 'true') {
    return { sent: false, reason: 'SMTP is not enabled in Settings.' };
  }
  if (!settings.smtpHost) {
    return { sent: false, reason: 'SMTP host is not configured.' };
  }

  const transport = nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort) || 587,
    secure: settings.smtpSecure === 'true',
    auth: settings.smtpUsername
      ? { user: settings.smtpUsername, pass: settings.smtpPassword ?? '' }
      : undefined,
  });

  const propertyLine = input.propertyLabel ? `\nProperty: ${input.propertyLabel}` : '';
  const text = [
    `Hello ${input.name},`,
    '',
    'A homeowner account was created for you in the HOA portal.',
    propertyLine.trim(),
    '',
    'Activate your account and set your password using this link:',
    input.activationUrl,
    '',
    'This link expires in 7 days. If you did not expect this email, you can ignore it.',
  ]
    .filter((line) => line !== '')
    .join('\n');

  const html = `
    <p>Hello ${escapeHtml(input.name)},</p>
    <p>A homeowner account was created for you in the HOA portal${
      input.propertyLabel ? ` for <strong>${escapeHtml(input.propertyLabel)}</strong>` : ''
    }.</p>
    <p>Activate your account and set your password:</p>
    <p><a href="${escapeHtml(input.activationUrl)}">${escapeHtml(input.activationUrl)}</a></p>
    <p>This link expires in 7 days. If you did not expect this email, you can ignore it.</p>
  `;

  try {
    await transport.sendMail({
      from: `"${settings.smtpFromName || 'HOA'}" <${
        settings.smtpFromEmail || settings.smtpUsername || 'no-reply@hoa.local'
      }>`,
      to: input.to,
      subject: 'Activate your homeowner account',
      text,
      html,
    });
    return { sent: true };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : 'Unable to send email',
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface ReservationEmailInput {
  to: string;
  name: string;
  reference: string | null;
  amenity: string;
  date: string;
  time: string;
  status: string;
  remarks?: string | null;
}

/** Status notification for a reservation. Best effort: never throws. */
export async function sendReservationEmail(input: ReservationEmailInput): Promise<MailResult> {
  const settings = await readSmtpSettings();
  if (settings.smtpEnabled !== 'true' || !settings.smtpHost) {
    return { sent: false, reason: 'SMTP is not configured.' };
  }

  const transport = nodemailer.createTransport({
    host: settings.smtpHost,
    port: Number(settings.smtpPort) || 587,
    secure: settings.smtpSecure === 'true',
    auth: settings.smtpUsername
      ? { user: settings.smtpUsername, pass: settings.smtpPassword ?? '' }
      : undefined,
  });

  const reference = input.reference ? ` (${input.reference})` : '';
  const text = [
    `Hello ${input.name},`,
    '',
    `Your reservation${reference} for ${input.amenity} is now ${input.status}.`,
    `Date: ${input.date}`,
    `Time: ${input.time}`,
    input.remarks ? `Remarks: ${input.remarks}` : '',
    '',
    'You can view the details in the HOA portal under Amenities → My Reservations.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    await transport.sendMail({
      from: `"${settings.smtpFromName || 'HOA'}" <${
        settings.smtpFromEmail || settings.smtpUsername || 'no-reply@hoa.local'
      }>`,
      to: input.to,
      subject: `Reservation ${input.status.toLowerCase()}${reference}`,
      text,
    });
    return { sent: true };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : 'Unable to send email',
    };
  }
}
