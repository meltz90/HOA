import nodemailer from 'nodemailer';
import net from 'node:net';
import type { HoaDatabase, StoredHomeowner } from './store.js';
import type { Announcement, PaymentTransaction, ServiceTicket } from '../src/types/hoa.js';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isAllowedSmtpHost(host: string): boolean {
  const trimmed = host.trim().toLowerCase();
  if (!trimmed || trimmed.length > 255) return false;
  if (trimmed === 'localhost' || trimmed === '0.0.0.0') return false;
  if (net.isIP(trimmed)) {
    if (
      trimmed.startsWith('127.') ||
      trimmed.startsWith('169.254.') ||
      trimmed.startsWith('10.') ||
      trimmed === '::1' ||
      trimmed.startsWith('fe80:')
    ) {
      return false;
    }
  }
  return /^[a-z0-9.-]+$/.test(trimmed);
}

function createTransporter(db: HoaDatabase) {
  const smtp = db.smtp;
  if (!smtp.host || !isAllowedSmtpHost(smtp.host)) {
    throw new Error('Invalid or missing SMTP host.');
  }
  if (!Number.isInteger(smtp.port) || smtp.port < 1 || smtp.port > 65535) {
    throw new Error('Invalid SMTP port.');
  }

  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.username
      ? {
          user: smtp.username,
          pass: smtp.password || '',
        }
      : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function formatFromHeader(db: HoaDatabase): string {
  const fromName = (db.smtp.fromName || db.tenant.hoaName).replace(/["\r\n]/g, '').trim();
  const fromEmail = (db.smtp.fromEmail || db.smtp.username || db.tenant.contactEmail).trim();
  return fromName ? `"${fromName}" <${fromEmail}>` : fromEmail;
}

export async function sendTestEmail(db: HoaDatabase, toEmail: string): Promise<{ messageId: string }> {
  const transporter = createTransporter(db);
  await transporter.verify();
  const info = await transporter.sendMail({
    from: formatFromHeader(db),
    to: toEmail,
    subject: `[${db.tenant.hoaName}] SMTP Notification Test`,
    text: `Your SMTP email notification service for ${db.tenant.hoaName} (${db.tenant.brandName}) is connected and ready to forward receipts, service updates, and announcements to homeowners.`,
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: ${escapeHtml(db.tenant.sidebarColor || '#0B253A')}; color: #ffffff; padding: 18px 24px;">
          <h2 style="margin: 0; font-size: 16px;">${escapeHtml(db.tenant.hoaName)}</h2>
          <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.85;">${escapeHtml(db.tenant.brandName)} Notification Service</p>
        </div>
        <div style="padding: 20px 24px; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">SMTP connection verified successfully.</p>
          <p style="color: #475569; font-size: 13px; margin-bottom: 0;">
            Homeowner Official Receipts, service request updates, and community announcements can now be forwarded automatically via this mail server.
          </p>
        </div>
      </div>
    `,
  });
  return { messageId: info.messageId || 'sent' };
}

export async function notifyPaymentReceipt(
  db: HoaDatabase,
  homeowner: StoredHomeowner,
  tx: PaymentTransaction
): Promise<{ sent: boolean; detail: string }> {
  if (!db.smtp.enabled || !db.smtp.autoNotifyPayments) {
    return { sent: false, detail: 'SMTP payment notification disabled.' };
  }
  if (!homeowner.email || !homeowner.email.includes('@')) {
    return { sent: false, detail: 'Homeowner has no valid email address.' };
  }
  try {
    const transporter = createTransporter(db);
    const totalBalance =
      homeowner.monthlyDuesBalance + homeowner.otherCollectionsBalance + homeowner.bondsBalance;
    const currency = db.tenant.currencySymbol || '₱';
    await transporter.sendMail({
      from: formatFromHeader(db),
      to: homeowner.email,
      subject: `[${db.tenant.hoaName}] Official Receipt ${tx.orNumber} — ${currency}${tx.amount.toLocaleString('en-US')}`,
      text: [
        `Dear ${homeowner.name},`,
        '',
        `Thank you for your payment to ${db.tenant.hoaName}.`,
        `Official Receipt: ${tx.orNumber}`,
        `Unit: ${homeowner.lot}, ${homeowner.block}`,
        `Category: ${tx.category} (${tx.period})`,
        `Channel: ${tx.method} (${tx.referenceNo})`,
        `Amount Paid: ${currency}${tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
        `Remaining Total Balance: ${currency}${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
        '',
        `${db.tenant.hoaName}`,
      ].join('\n'),
      html: `
        <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: ${escapeHtml(db.tenant.sidebarColor || '#0B253A')}; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 16px;">Official Receipt · ${escapeHtml(tx.orNumber)}</h2>
            <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.85;">${escapeHtml(db.tenant.hoaName)}</p>
          </div>
          <div style="padding: 20px 24px; font-size: 13px; line-height: 1.6;">
            <p style="margin-top: 0;">Dear <strong>${escapeHtml(homeowner.name)}</strong>,</p>
            <p>Your HOA payment has been verified and posted to your unit ledger.</p>
            <table style="width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px;">
              <tr><td style="padding: 6px 0; color: #64748b;">Unit</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${escapeHtml(homeowner.lot)}, ${escapeHtml(homeowner.block)}</td></tr>
              <tr><td style="padding: 6px 0; color: #64748b;">Category &amp; Period</td><td style="padding: 6px 0; text-align: right;">${escapeHtml(tx.category)} · ${escapeHtml(tx.period)}</td></tr>
              <tr><td style="padding: 6px 0; color: #64748b;">Payment Channel</td><td style="padding: 6px 0; text-align: right;">${escapeHtml(tx.method)} (${escapeHtml(tx.referenceNo)})</td></tr>
              <tr><td style="padding: 8px 0; border-top: 1px solid #e2e8f0; font-weight: 700;">Amount Paid</td><td style="padding: 8px 0; border-top: 1px solid #e2e8f0; text-align: right; font-weight: 700; color: #047857;">${escapeHtml(currency)}${tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td></tr>
              <tr><td style="padding: 6px 0; color: #64748b;">Remaining Balance</td><td style="padding: 6px 0; text-align: right; font-weight: 600;">${escapeHtml(currency)}${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td></tr>
            </table>
            <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">${escapeHtml(db.tenant.officeAddress)} · ${escapeHtml(db.tenant.contactEmail)}</p>
          </div>
        </div>
      `,
    });
    return { sent: true, detail: `Receipt forwarded to ${homeowner.email}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to send email.';
    console.error('SMTP payment notification error:', msg);
    return { sent: false, detail: `Payment posted; email failed (${msg})` };
  }
}

export async function notifyTicketUpdate(
  db: HoaDatabase,
  homeowner: StoredHomeowner | undefined,
  ticket: ServiceTicket
): Promise<{ sent: boolean; detail: string }> {
  if (!db.smtp.enabled || !db.smtp.autoNotifyTickets || !homeowner?.email) {
    return { sent: false, detail: 'Ticket email notification skipped.' };
  }
  try {
    const transporter = createTransporter(db);
    await transporter.sendMail({
      from: formatFromHeader(db),
      to: homeowner.email,
      subject: `[${db.tenant.hoaName}] Ticket ${ticket.id} Update: ${ticket.status}`,
      text: [
        `Dear ${homeowner.name},`,
        '',
        `Your service request (${ticket.id}) has been updated.`,
        `Title: ${ticket.title}`,
        `Status: ${ticket.status}`,
        `Assigned Staff: ${ticket.assignedStaff}`,
        ticket.adminNotes ? `Admin Note: ${ticket.adminNotes}` : '',
        '',
        db.tenant.hoaName,
      ]
        .filter(Boolean)
        .join('\n'),
      html: `
        <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: ${escapeHtml(db.tenant.sidebarColor || '#0B253A')}; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 16px;">Service Ticket Update · ${escapeHtml(ticket.id)}</h2>
            <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.85;">${escapeHtml(db.tenant.hoaName)}</p>
          </div>
          <div style="padding: 20px 24px; font-size: 13px; line-height: 1.6;">
            <p style="margin-top: 0;">Dear <strong>${escapeHtml(homeowner.name)}</strong>,</p>
            <p><strong>${escapeHtml(ticket.title)}</strong></p>
            <p>Status: <strong>${escapeHtml(ticket.status)}</strong><br/>Assigned: ${escapeHtml(ticket.assignedStaff)}</p>
            ${ticket.adminNotes ? `<p style="padding: 10px 12px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">Note: ${escapeHtml(ticket.adminNotes)}</p>` : ''}
          </div>
        </div>
      `,
    });
    return { sent: true, detail: `Ticket update sent to ${homeowner.email}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to send ticket email.';
    console.error('SMTP ticket notification error:', msg);
    return { sent: false, detail: msg };
  }
}

export async function notifyAnnouncementBroadcast(
  db: HoaDatabase,
  announcement: Announcement
): Promise<{ sent: boolean; count: number; detail: string }> {
  if (!db.smtp.enabled || !db.smtp.autoNotifyAnnouncements) {
    return { sent: false, count: 0, detail: 'Announcement email broadcast disabled.' };
  }
  const recipients = Array.from(
    new Set(
      db.homeowners
        .filter((h) => h.status === 'active' && h.email && h.email.includes('@'))
        .map((h) => h.email.trim())
    )
  );
  if (recipients.length === 0) {
    return { sent: false, count: 0, detail: 'No active homeowner emails found.' };
  }
  try {
    const transporter = createTransporter(db);
    await transporter.sendMail({
      from: formatFromHeader(db),
      to: db.smtp.fromEmail || db.smtp.username || db.tenant.contactEmail,
      bcc: recipients,
      subject: `[${db.tenant.hoaName}] ${announcement.category}: ${announcement.title}`,
      text: `${announcement.title}\n\n${announcement.summary}\n\n${announcement.content}\n\n— ${announcement.author}`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
          <div style="background: ${escapeHtml(db.tenant.sidebarColor || '#0B253A')}; color: #ffffff; padding: 18px 24px;">
            <h2 style="margin: 0; font-size: 16px;">${escapeHtml(announcement.title)}</h2>
            <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.85;">${escapeHtml(db.tenant.hoaName)} · ${escapeHtml(announcement.category)}</p>
          </div>
          <div style="padding: 20px 24px; font-size: 13px; line-height: 1.6;">
            <p style="font-weight: 600; margin-top: 0;">${escapeHtml(announcement.summary)}</p>
            <p style="white-space: pre-line; color: #334155;">${escapeHtml(announcement.content)}</p>
            <p style="color: #64748b; font-size: 12px; margin-bottom: 0;">${escapeHtml(announcement.author)} · ${escapeHtml(announcement.publishedAt)}</p>
          </div>
        </div>
      `,
    });
    return { sent: true, count: recipients.length, detail: `Broadcast emailed to ${recipients.length} homeowners` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to broadcast announcement.';
    console.error('SMTP announcement broadcast error:', msg);
    return { sent: false, count: 0, detail: msg };
  }
}
