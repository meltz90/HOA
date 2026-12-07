import cron from 'node-cron';
import { prisma } from './prisma.js';
import { sendBillingEmail } from './billingMailer.js';

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

/**
 * Reads billing settings from the database.
 */
async function readBillingSettings(): Promise<Record<string, string>> {
  const rows = await prisma.billingSetting.findMany();
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/**
 * Generates monthly dues for all active properties for a given billing period.
 * Skips properties that already have a statement for the period.
 * Returns created statements and errors.
 */
async function generateMonthlyDues(
  period: string,
  startDate: Date,
  endDate: Date,
  triggeredBy: string = 'SYSTEM',
) {
  const settings = await readBillingSettings();
  const duesAmount = Number(settings.monthlyDuesAmount ?? 1000);
  const paymentDueDay = Number(settings.paymentDueDay ?? 15);
  const billingEnabled = settings.billingEnabled !== 'false';

  if (!billingEnabled) {
    return { created: [], errors: [], message: 'Automatic billing is disabled.' };
  }

  // Find or create the billing period
  let billingPeriod = await prisma.billingPeriod.findUnique({
    where: { period },
  });

  if (!billingPeriod) {
    billingPeriod = await prisma.billingPeriod.create({
      data: {
        period,
        startDate,
        endDate,
        duesAmount,
        status: 'OPEN',
      },
    });
  }

  // Get all active properties with their residents and billing config
  const properties = await prisma.property.findMany({
    where: { status: 'OCCUPIED' },
    include: {
      propertyBillingConfiguration: true,
      residents: {
        where: { status: 'ACTIVE', type: 'OWNER' },
        include: { user: true },
      },
    },
  });

  const created: any[] = [];
  const errors: any[] = [];

  for (const property of properties) {
    // Skip if already billed for this period
    const existing = await prisma.billingStatement.findUnique({
      where: { periodId_propertyId: { periodId: billingPeriod.id, propertyId: property.id } },
    });
    if (existing) {
      continue;
    }

    const resident = property.residents?.[0];
    const config = property.propertyBillingConfiguration;

    let currentDues = duesAmount;
    if (config?.usesLotAreaRate && config?.ratePerSqMeter && config?.lotArea) {
      currentDues = config.ratePerSqMeter * config.lotArea;
    } else if (config?.customDuesAmount) {
      currentDues = config.customDuesAmount;
    }

    // Calculate previous balance from unpaid statements
    const previousBalance = await prisma.billingStatement.aggregate({
      where: {
        propertyId: property.id,
        status: { in: ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'] },
        periodId: { not: billingPeriod.id },
      },
      _sum: { outstandingBalance: true },
    });

    const totalAmountDue = (previousBalance._sum.outstandingBalance ?? 0) + currentDues;

    // Compute due date using the payment due day from settings
    const dueDate = new Date(
      endDate.getFullYear(),
      endDate.getMonth(),
      paymentDueDay,
    );

    try {
      const statement = await prisma.billingStatement.create({
        data: {
          referenceNumber: `BS-${period}-${property.code.replace(/-/g, '')}`,
          periodId: billingPeriod.id,
          propertyId: property.id,
          residentId: resident?.id ?? null,
          userId: resident?.user?.id ?? null,
          billingDate: new Date(),
          dueDate,
          previousBalance: previousBalance._sum.outstandingBalance ?? 0,
          currentDues,
          totalAmountDue,
          outstandingBalance: totalAmountDue,
          status: 'UNPAID',
          generatedAt: new Date(),
          generatedById: null, // System-generated
        },
        include: { property: true, resident: true, period: true },
      });

      // Create line item for current dues
      await prisma.billingLineItem.create({
        data: {
          statementId: statement.id,
          description: `${period} Association Dues`,
          chargeType: 'DUES',
          amount: currentDues,
        },
      });

      // Create previous balance line item if any
      if ((previousBalance._sum.outstandingBalance ?? 0) > 0) {
        await prisma.billingLineItem.create({
          data: {
            statementId: statement.id,
            description: 'Previous Outstanding Balance',
            chargeType: 'ADJUSTMENT',
            amount: previousBalance._sum.outstandingBalance ?? 0,
          },
        });
      }

      created.push(statement);

      // Send notifications (best effort, never throws)
      await sendBillingNotifications(statement, property, resident, 'BILLING');
    } catch (err) {
      errors.push({
        propertyId: property.id,
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }

  // Update period status
  await prisma.billingPeriod.update({
    where: { id: billingPeriod.id },
    data: { generatedAt: new Date(), generatedById: null },
  });

  // Record job log
  await prisma.billingJobLog.create({
    data: {
      jobType: 'BILL_GENERATION',
      status: errors.length > 0 ? 'FAILED' : 'COMPLETED',
      recordsProcessed: created.length,
      recordsFailed: errors.length,
      error: errors.length > 0 ? JSON.stringify(errors) : null,
      triggeredBy,
    },
  });

  return { created, errors, message: `Generated ${created.length} billing statement(s)` };
}

/**
 * Sends billing notifications for a statement.
 * Never throws.
 */
async function sendBillingNotifications(
  statement: any,
  property: any,
  resident: any,
  type: 'BILLING' | 'REMINDER' | 'PAYMENT_CONFIRMATION' | 'OVERDUE',
) {
  if (!resident?.user) return;

  const settings = await readBillingSettings();
  const notificationsEnabled =
    settings.automaticBillingNotification !== 'false' &&
    settings.emailNotification !== 'false';

  // Create in-app notification
  try {
    const titleMap: Record<string, string> = {
      BILLING: 'Monthly Association Dues',
      REMINDER: 'Monthly Dues Payment Reminder',
      PAYMENT_CONFIRMATION: 'Payment Received',
      OVERDUE: 'Monthly Dues Overdue',
    };

    const messageMap: Record<string, string> = {
      BILLING: `Your association dues for ${statement.period?.period ?? 'this period'} have been generated.`,
      REMINDER: `This is a reminder that your monthly association dues are due on ${new Date(statement.dueDate).toLocaleDateString()}.`,
      PAYMENT_CONFIRMATION: `We have received your payment for ${statement.period?.period ?? 'this period'}.`,
      OVERDUE: `Your monthly association dues for ${statement.period?.period ?? 'this period'} are now overdue.`,
    };

    await prisma.notification.create({
      data: {
        userId: resident.user.id,
        homeownerId: resident.id,
        title: titleMap[type],
        message: messageMap[type],
        notificationType: 'ANNOUNCEMENT',
        isRead: false,
      },
    });

    // Record billing notification
    await prisma.billingNotification.create({
      data: {
        statementId: statement.id,
        residentId: resident.id,
        propertyId: property.id,
        notificationType: type === 'BILLING' ? 'BILLING' : type === 'REMINDER' ? 'REMINDER' : type === 'PAYMENT_CONFIRMATION' ? 'PAYMENT_CONFIRMATION' : 'OVERDUE',
        title: titleMap[type],
        message: messageMap[type],
        channel: 'IN_APP',
        status: 'SENT',
      },
    });
  } catch {
    // Notification failure should not fail billing
  }

  // Send email (best effort)
  try {
    const emailEnabled =
      settings.emailNotification !== 'false' &&
      settings.smtpEnabled === 'true' &&
      settings.smtpHost;

    if (emailEnabled && resident.user.email) {
      await sendBillingEmail({
        to: resident.user.email,
        name: `${resident.firstName} ${resident.lastName}`.trim(),
        referenceNumber: statement.referenceNumber,
        propertyLabel: `${property.code} · Block ${property.block ?? '—'} / Lot ${property.lot ?? '—'}`,
        period: statement.period?.period ?? '',
        amount: Number(statement.totalAmountDue),
        dueDate: new Date(statement.dueDate).toLocaleDateString(),
        status: statement.status,
        type,
      }).catch(() => {
        // Email failure should not fail billing
      });

      // Record email delivery status
      await prisma.billingNotification.create({
        data: {
          statementId: statement.id,
          residentId: resident.id,
          propertyId: property.id,
          notificationType: type === 'BILLING' ? 'BILLING' : type === 'REMINDER' ? 'REMINDER' : type === 'PAYMENT_CONFIRMATION' ? 'PAYMENT_CONFIRMATION' : 'OVERDUE',
          title: type === 'BILLING' ? 'Monthly Association Dues' : type === 'REMINDER' ? 'Monthly Dues Payment Reminder' : type === 'PAYMENT_CONFIRMATION' ? 'Payment Received' : 'Monthly Dues Overdue',
          message: type === 'BILLING'
            ? `Your association dues for ${statement.period?.period ?? 'this period'} have been generated.`
            : type === 'REMINDER'
              ? `This is a reminder that your monthly association dues are due on ${new Date(statement.dueDate).toLocaleDateString()}.`
              : type === 'PAYMENT_CONFIRMATION'
                ? `We have received your payment for ${statement.period?.period ?? 'this period'}.`
                : `Your monthly association dues for ${statement.period?.period ?? 'this period'} are now overdue.`,
          channel: 'EMAIL',
          status: 'SENT',
        },
      }).catch(() => {
        // Ignore
      });
    }
  } catch {
    // Email failure should not fail billing
  }
}

/**
 * Updates overdue status for bills past due date with remaining balance.
 */
async function updateOverdueStatus() {
  const now = new Date();

  const overdueStatements = await prisma.billingStatement.findMany({
    where: {
      status: { in: ['UNPAID', 'PARTIALLY_PAID'] },
      dueDate: { lt: now },
      outstandingBalance: { gt: 0 },
    },
    include: {
      property: true,
      resident: { include: { user: true } },
      period: true,
    },
  });

    for (const statement of overdueStatements) {
      await prisma.billingStatement.update({
        where: { id: statement.id },
        data: { status: 'OVERDUE', isOverdue: true },
      });

      // Send overdue notification
      if (statement.resident?.user) {
        await sendBillingNotifications(
          statement,
          statement.property,
          statement.resident,
          'OVERDUE',
        ).catch(() => {});
      }
    }

    return overdueStatements.length;
  }

  /**
   * Sends payment reminders 3 days before due date for unpaid/partially paid bills.
   */
  async function sendPaymentReminders() {
    const settings = await readBillingSettings();
    if (settings.upcomingDueReminder === 'false' || settings.paymentDueReminder === 'false') {
      return { sent: 0 };
    }

    const now = new Date();
    const reminderDate = new Date();
    reminderDate.setDate(reminderDate.getDate() + 3);

    const statements = await prisma.billingStatement.findMany({
      where: {
        status: { in: ['UNPAID', 'PARTIALLY_PAID'] },
        dueDate: {
          gte: new Date(reminderDate.getFullYear(), reminderDate.getMonth(), reminderDate.getDate()),
          lt: new Date(reminderDate.getFullYear(), reminderDate.getMonth(), reminderDate.getDate() + 1),
        },
        outstandingBalance: { gt: 0 },
      },
      include: {
        property: true,
        resident: { include: { user: true } },
        period: true,
      },
    });

    let sent = 0;
    for (const statement of statements) {
      if (statement.resident?.user) {
        await sendBillingNotifications(
          statement,
          statement.property,
          statement.resident,
          'REMINDER',
        ).catch(() => {});
        sent++;
      }
    }

    return { sent };
  }

  /**
   * Starts all billing cron jobs. Call once at server startup.
   */
  export function startBillingScheduler() {
    // Every 1st of month at 12:01 AM - Generate monthly dues
    cron.schedule('1 0 1 * *', async () => {
      const now = new Date();
      const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      try {
        const result = await generateMonthlyDues(period, startDate, endDate, 'SYSTEM');
        console.log(`[Billing Scheduler] ${result.message}`, new Date().toISOString());
        if (result.errors.length > 0) {
          console.error(`[Billing Scheduler] Errors:`, result.errors);
        }
      } catch (err) {
        console.error(`[Billing Scheduler] Generation failed:`, err);
        await prisma.billingJobLog.create({
          data: {
            jobType: 'BILL_GENERATION',
            status: 'FAILED',
            recordsProcessed: 0,
            recordsFailed: 0,
            error: err instanceof Error ? err.message : 'Unknown error',
            triggeredBy: 'SYSTEM',
          },
        });
      }
    });

    // Every day at 9:00 AM - Send payment reminders (3 days before due)
    cron.schedule('0 9 * * *', async () => {
      try {
        const result = await sendPaymentReminders();
        console.log(`[Billing Scheduler] Sent ${result.sent} payment reminders`, new Date().toISOString());
      } catch (err) {
        console.error(`[Billing Scheduler] Reminder failed:`, err);
      }
    });

    // Every day at 9:30 AM - Update overdue status
    cron.schedule('30 9 * * *', async () => {
      try {
        const count = await updateOverdueStatus();
        if (count > 0) {
          console.log(`[Billing Scheduler] Marked ${count} statement(s) as overdue`, new Date().toISOString());
        }
      } catch (err) {
        console.error(`[Billing Scheduler] Overdue update failed:`, err);
      }
    });

    console.log('[Billing Scheduler] Cron jobs started');
  }

  export {
    generateMonthlyDues,
    sendBillingNotifications,
    updateOverdueStatus,
    sendPaymentReminders,
    readBillingSettings,
  };
