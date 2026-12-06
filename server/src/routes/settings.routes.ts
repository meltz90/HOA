import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

const payloadSchema = z.object({
  settings: z.record(z.string(), z.string()),
});

router.get(
  '/',
  requirePermission('settings.view'),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const groups: Record<string, string[]> = {};
    for (const row of rows) {
      groups[row.group] = groups[row.group] ?? [];
      groups[row.group].push(row.key);
    }
    res.json({ settings, groups });
  }),
);

router.put(
  '/',
  requirePermission('settings.manage'),
  asyncHandler(async (req, res) => {
    const parsed = payloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Settings must be a key/value object' });
    }

    const entries = Object.entries(parsed.data.settings);
    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.setting.upsert({
          where: { key },
          update: { value },
          create: { key, value, group: key in KNOWN_GROUPS ? KNOWN_GROUPS[key] : 'general' },
        }),
      ),
    );

    const rows = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
    res.json({ settings: Object.fromEntries(rows.map((row) => [row.key, row.value])) });
  }),
);

const KNOWN_GROUPS: Record<string, string> = {
  organizationName: 'general',
  organizationAddress: 'general',
  contactEmail: 'general',
  contactPhone: 'general',
  timezone: 'general',
  dateFormat: 'general',
  currency: 'billing',
  fiscalYearStart: 'billing',
  monthlyDues: 'billing',
  lateFeePercent: 'billing',
  gracePeriodDays: 'billing',
  hoaName: 'customization',
  subdivisionName: 'customization',
  brandName: 'customization',
  brandSubtitle: 'customization',
  currencySymbol: 'customization',
  monthlyDuesAmount: 'customization',
  accentTheme: 'customization',
  primaryColor: 'customization',
  sidebarColor: 'customization',
  accentColor: 'customization',
  logoPreset: 'customization',
  logoImage: 'customization',
  officeAddress: 'customization',
  gcashMerchantNumber: 'customization',
  gcashMerchantName: 'customization',
  mayaMerchantNumber: 'customization',
  qrPhMerchantId: 'customization',
  documentCategories: 'customization',
  loginHeroImage: 'customization',
  smtpEnabled: 'smtp',
  smtpHost: 'smtp',
  smtpPort: 'smtp',
  smtpSecure: 'smtp',
  smtpUsername: 'smtp',
  smtpPassword: 'smtp',
  smtpFromName: 'smtp',
  smtpFromEmail: 'smtp',
  autoNotifyPayments: 'smtp',
  autoNotifyAnnouncements: 'smtp',
  autoNotifyTickets: 'smtp',
};

export default router;
