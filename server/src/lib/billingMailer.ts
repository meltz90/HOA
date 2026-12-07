import nodemailer from 'nodemailer';
import { prisma } from './prisma.js';

export interface BillingEmailInput {
  to: string;
  name: string;
  referenceNumber: string;
  propertyLabel: string;
  period: string;
  amount: number;
  dueDate: string;
  status: string;
  type: 'BILLING' | 'REMINDER' | 'PAYMENT_CONFIRMATION' | 'OVERDUE';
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
 * Sends billing-related emails using SMTP settings.
 * Never throws: billing should succeed even when email delivery is unavailable.
 */
export async function sendBillingEmail(input: BillingEmailInput): Promise<MailResult> {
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

  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  });

  const subjectMap: Record<string, string> = {
    BILLING: `ASNHA Monthly Association Dues – ${input.period}`,
    REMINDER: `ASNHA Monthly Dues Payment Reminder – ${input.period}`,
    PAYMENT_CONFIRMATION: `ASNHA Payment Received – ${input.period}`,
    OVERDUE: `ASNHA Monthly Dues Overdue – ${input.period}`,
  };

  const bodyMap: Record<string, string> = {
    BILLING: `
Dear ${input.name},

Your monthly association dues for ${input.period} are now available.

Property: ${input.propertyLabel}
Monthly Dues: ${money.format(input.amount)}
Due Date: ${input.dueDate}
Amount Due: ${money.format(input.amount)}

Please settle your association dues on or before the due date.

You may log in to the ASNHA Management System to view your billing details and payment history.

Thank you.

Amaia Series Nuvali Homeowners' Association, Inc. (ASNHA)
    `,
    REMINDER: `
Dear ${input.name},

This is a reminder that your ASNHA monthly association dues of ${money.format(input.amount)} for ${input.period} are due on ${input.dueDate}.

Property: ${input.propertyLabel}

If payment has already been made, please disregard this reminder.

You may log in to the ASNHA Management System to view your billing details and payment history.

Thank you.

Amaia Series Nuvali Homeowners' Association, Inc. (ASNHA)
    `,
    PAYMENT_CONFIRMATION: `
Dear ${input.name},

We have received your payment of ${money.format(input.amount)} for your ${input.period} association dues.

Property: ${input.propertyLabel}
Payment Date: ${input.dueDate}
Amount Paid: ${money.format(input.amount)}
Remaining Balance: ${money.format(input.amount === 0 ? 0 : input.amount)}
Status: ${input.status}

Thank you for your payment.

Amaia Series Nuvali Homeowners' Association, Inc. (ASNHA)
    `,
    OVERDUE: `
Dear ${input.name},

This is a notice that your ASNHA monthly association dues of ${money.format(input.amount)} for ${input.period} are now overdue.

Property: ${input.propertyLabel}
Due Date: ${input.dueDate}
Amount Due: ${money.format(input.amount)}

Please settle your association dues immediately to avoid further penalties.

You may log in to the ASNHA Management System to view your billing details and payment history.

Thank you.

Amaia Series Nuvali Homeowners' Association, Inc. (ASNHA)
    `,
  };

  try {
    await transport.sendMail({
      from: `"${settings.smtpFromName || 'ASNHA'}" <${
        settings.smtpFromEmail || settings.smtpUsername || 'no-reply@amaiavillage.local'
      }>`,
      to: input.to,
      subject: subjectMap[input.type],
      text: bodyMap[input.type],
    });
    return { sent: true };
  } catch (error) {
    return {
      sent: false,
      reason: error instanceof Error ? error.message : 'Unable to send email',
    };
  }
}
