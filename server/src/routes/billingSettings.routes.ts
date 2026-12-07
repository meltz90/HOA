import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

const DEFAULT_SETTINGS: Record<string, string> = {
  billingEnabled: 'true',
  monthlyDuesAmount: '1000',
  billingGenerationDay: '1',
  paymentDueDay: '15',
  gracePeriodDays: '5',
  penaltyApplicationDay: '21',
  defaultBillingStartDate: new Date().toISOString().slice(0, 10),
  currency: 'PHP',
  timezone: 'Asia/Manila',
  fixedMonthlyAmount: 'true',
  lotAreaBasedComputation: 'false',
  ratePerSqMeter: '0',
  automaticBalanceCarryover: 'true',
  advancePaymentSupport: 'true',
  partialPaymentSupport: 'true',
  automaticPenalty: 'false',
  penaltyType: 'NONE',
  fixedPenaltyAmount: '50',
  percentagePenaltyRate: '0',
  penaltyCalculationBasis: 'OUTSTANDING',
  oneTimeOrRecurring: 'ONE_TIME',
  maximumPenaltyAmount: '0',
  automaticBillingNotification: 'true',
  upcomingDueReminder: 'true',
  paymentDueReminder: 'true',
  gracePeriodReminder: 'true',
  overduePaymentReminder: 'true',
  penaltyNotification: 'true',
  paymentConfirmationNotification: 'true',
  automaticSOAGeneration: 'true',
  associationLogo: '',
  associationName: 'Amaia Series Nuvali Homeowners Association',
  contactInformation: 'office@amaiavillage.local · +63 917 555 0102',
  paymentInstructions: 'Pay via GCash, Maya, bank transfer, or at the admin office.',
  bankAccountDetails: '',
  soaFooterAndRemarks: 'Please settle your dues on time.',
};

router.get(
  '/',
  requirePermission('billing.settings'),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.billingSetting.findMany();
    const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    // Merge with defaults
    const merged = { ...DEFAULT_SETTINGS, ...settings };
    res.json({ settings });
  }),
);

router.put(
  '/',
  requirePermission('billing.settings'),
  asyncHandler(async (req, res) => {
    const { settings } = z.object({ settings: z.record(z.string(), z.string()) }).parse(req.body);

    const entries = Object.entries(settings);
    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.billingSetting.upsert({
          where: { key },
          update: { value, updatedById: req.user!.id },
          create: { key, value, updatedById: req.user!.id },
        }),
      ),
    );

    // Record audit history
    for (const [key, value] of entries) {
      const existing = await prisma.billingSetting.findUnique({ where: { key } });
      await prisma.billingSettingHistory.create({
        data: {
          key,
          oldValue: existing?.value ?? null,
          newValue: value,
          changedById: req.user!.id,
        },
      });
    }

    const rows = await prisma.billingSetting.findMany();
    const merged = { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((row) => [row.key, row.value])) };
    res.json({ settings: merged });
  }),
);

router.get(
  '/defaults',
  requirePermission('billing.settings'),
  asyncHandler(async (_req, res) => {
    res.json({ settings: DEFAULT_SETTINGS });
  }),
);

export default router;
