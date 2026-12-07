import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  generateMonthlyDues,
  sendPaymentReminders,
  updateOverdueStatus,
  readBillingSettings,
} from '../lib/billingScheduler.js';

const router = Router();
router.use(authenticate);

/**
 * Manually trigger monthly dues generation.
 * Admin only. Checks for duplicates before creating.
 */
router.post(
  '/billing/automation/generate',
  requirePermission('billing.settings'),
  asyncHandler(async (req, res) => {
    const { period, startDate, endDate } = z.object({
      period: z.string().min(1),
      startDate: z.string().datetime(),
      endDate: z.string().datetime(),
    }).parse(req.body);

    // Check if period already exists
    const existing = await prisma.billingPeriod.findUnique({
      where: { period },
    });
    if (existing) {
      return res.status(409).json({
        message: `Billing period '${period}' already exists.`,
        existing,
      });
    }

    const result = await generateMonthlyDues(
      period,
      new Date(startDate),
      new Date(endDate),
      req.user!.id,
    );

    return res.status(201).json(result);
  }),
);

/**
 * Manually trigger payment reminders for bills due in 3 days.
 * Admin only.
 */
router.post(
  '/billing/automation/reminders',
  requirePermission('billing.settings'),
  asyncHandler(async (_req, res) => {
    const result = await sendPaymentReminders();
    return res.json(result);
  }),
);

/**
 * Manually trigger overdue status update.
 * Admin only.
 */
router.post(
  '/billing/automation/overdue',
  requirePermission('billing.settings'),
  asyncHandler(async (_req, res) => {
    const count = await updateOverdueStatus();
    return res.json({ updated: count });
  }),
);

/**
 * Get billing automation status and settings.
 * Admin only.
 */
router.get(
  '/billing/automation/status',
  requirePermission('billing.settings'),
  asyncHandler(async (_req, res) => {
    const settings = await readBillingSettings();
    const recentJobs = await prisma.billingJobLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 10,
    });

    const activePeriods = await prisma.billingPeriod.findMany({
      where: { status: 'OPEN' },
      orderBy: { startDate: 'desc' },
      take: 5,
    });

    return res.json({
      settings: {
        billingEnabled: settings.billingEnabled,
        monthlyDuesAmount: settings.monthlyDuesAmount,
        billingGenerationDay: settings.billingGenerationDay,
        paymentDueDay: settings.paymentDueDay,
        automaticBillingNotification: settings.automaticBillingNotification,
        upcomingDueReminder: settings.upcomingDueReminder,
        paymentDueReminder: settings.paymentDueReminder,
      },
      recentJobs,
      activePeriods,
    });
  }),
);

export default router;
