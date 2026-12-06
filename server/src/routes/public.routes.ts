import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

/**
 * Branding values that are safe to expose before authentication.
 * Used by the login screen so it can match the configured organization.
 */
const PUBLIC_KEYS = [
  'organizationName',
  'organizationAddress',
  'contactEmail',
  'contactPhone',
  'hoaName',
  'subdivisionName',
  'brandName',
  'brandSubtitle',
  'officeAddress',
  'primaryColor',
  'sidebarColor',
  'accentColor',
  'logoPreset',
  'logoImage',
  'loginHeroImage',
  'currencySymbol',
];

router.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const rows = await prisma.setting.findMany({
      where: { key: { in: PUBLIC_KEYS } },
    });
    res.json({ config: Object.fromEntries(rows.map((row) => [row.key, row.value])) });
  }),
);

export default router;
