import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

/**
 * Dashboard cards available for role-based customization.
 * The frontend uses this same list to render the customizer.
 */
export const DASHBOARD_CARDS = [
  { id: 'properties', label: 'Properties', hint: 'Units on record' },
  { id: 'residents', label: 'Residents', hint: 'Owners and tenants' },
  { id: 'billing', label: 'Billing Dues', hint: 'Outstanding balances' },
  { id: 'payments', label: 'Recent Payments', hint: 'Latest collections' },
  { id: 'collection_rate', label: 'Collection Rate', hint: 'Billed vs paid' },
  { id: 'expenses', label: 'Expenses', hint: 'Recorded expenses' },
  { id: 'violations', label: 'Open Violations', hint: 'Needs attention' },
  { id: 'work_orders', label: 'Service Requests', hint: 'Maintenance queue' },
  { id: 'announcements', label: 'Announcements', hint: 'Published updates' },
  { id: 'documents', label: 'Documents', hint: 'Bylaws, policies, forms' },
  { id: 'meetings', label: 'Upcoming Meetings', hint: 'Board and community' },
] as const;

interface DashboardCardConfig {
  id: string;
  enabled: boolean;
  order: number;
}

interface DashboardConfig {
  cards: DashboardCardConfig[];
}

const SETTING_PREFIX = 'dashboard_';

function configKeyForRole(roleName: string): string {
  return `${SETTING_PREFIX}${roleName.replace(/\s+/g, '_')}`;
}

function defaultConfig(): DashboardConfig {
  return {
    cards: DASHBOARD_CARDS.map((card, index) => ({
      id: card.id,
      enabled: true,
      order: index,
    })),
  };
}

const payloadSchema = z.object({
  cards: z.array(
    z.object({
      id: z.string(),
      enabled: z.boolean(),
      order: z.number(),
    }),
  ),
});

/** GET /api/dashboard-config — all role dashboard configs */
router.get(
  '/',
  requirePermission('settings.manage'),
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    const keys = roles.map((r) => configKeyForRole(r.name));
    const rows = await prisma.setting.findMany({
      where: { key: { in: keys } },
    });
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));

    const configs = roles.map((role) => {
      const raw = byKey[configKeyForRole(role.name)];
      let config: DashboardConfig;
      try {
        config = JSON.parse(raw ?? 'null') ?? defaultConfig();
      } catch {
        config = defaultConfig();
      }
      return { roleId: role.id, roleName: role.name, config };
    });

    res.json({ configs });
  }),
);

/** GET /api/dashboard-config/:roleName — single role config */
router.get(
  '/:roleName',
  requirePermission('settings.manage'),
  asyncHandler(async (req, res) => {
    const role = await prisma.role.findUnique({
      where: { name: req.params.roleName },
      select: { id: true, name: true },
    });
    if (!role) return res.status(404).json({ message: 'Role not found' });

    const raw = await prisma.setting.findUnique({
      where: { key: configKeyForRole(role.name) },
    });
    let config: DashboardConfig;
    try {
      config = JSON.parse(raw?.value ?? 'null') ?? defaultConfig();
    } catch {
      config = defaultConfig();
    }

    res.json({ roleId: role.id, roleName: role.name, config });
  }),
);

/** PUT /api/dashboard-config/:roleName — save a role's dashboard config */
router.put(
  '/:roleName',
  requirePermission('settings.manage'),
  asyncHandler(async (req, res) => {
    const role = await prisma.role.findUnique({
      where: { name: req.params.roleName },
      select: { id: true, name: true },
    });
    if (!role) return res.status(404).json({ message: 'Role not found' });

    const parsed = payloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid dashboard config' });
    }

    const cards = parsed.data.cards
      .map((c, index) => ({ ...c, order: c.order !== undefined ? c.order : index }))
      .sort((a, b) => a.order - b.order);

    const config: DashboardConfig = { cards };
    const key = configKeyForRole(role.name);

    await prisma.setting.upsert({
      where: { key },
      update: { value: JSON.stringify(config) },
      create: { key, value: JSON.stringify(config), group: 'dashboard' },
    });

    res.json({ roleId: role.id, roleName: role.name, config });
  }),
);

export default router;
