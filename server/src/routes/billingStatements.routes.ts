import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  generateMonthlyDues,
  readBillingSettings,
} from '../lib/billingScheduler.js';

const router = Router();
router.use(authenticate);

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

/**
 * List all billing statements with optional filters.
 */
router.get(
  '/statements',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    const periodId = String(req.query.periodId ?? '');
    const status = String(req.query.status ?? '');
    const propertyId = String(req.query.propertyId ?? '');
    const q = String(req.query.q ?? '').trim();

    const where: Record<string, unknown> = {};
    if (periodId) where.periodId = periodId;
    if (status) where.status = status;
    if (propertyId) where.propertyId = propertyId;
    if (q) {
      where.OR = [
        { referenceNumber: { contains: q, mode: 'insensitive' } },
        { property: { code: { contains: q, mode: 'insensitive' } } },
        { property: { address: { contains: q, mode: 'insensitive' } } },
        { resident: { firstName: { contains: q, mode: 'insensitive' } } },
        { resident: { lastName: { contains: q, mode: 'insensitive' } } },
      ];
    }

    // Homeowners can only see their own statements
    if (req.user?.role.name === 'Homeowner') {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user.id },
        select: { id: true },
      });
      if (resident) {
        where.residentId = resident.id;
      } else {
        where.residentId = 'no-resident-found';
      }
    }

    const statements = await prisma.billingStatement.findMany({
      where,
      include: {
        property: true,
        resident: true,
        period: true,
        user: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { billingDate: 'desc' },
    });

    return res.json({ items: statements, total: statements.length });
  }),
);

/**
 * Generate monthly dues for a specific period.
 */
router.post(
  '/statements/generate',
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
 * Get a single billing statement by ID.
 */
router.get(
  '/statements/:id',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    const statement = await prisma.billingStatement.findUnique({
      where: { id: req.params.id },
      include: {
        property: true,
        resident: true,
        period: true,
        user: { select: { id: true, firstName: true, lastName: true } },
        lineItems: true,
        billingPayments: true,
      },
    });

    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    return res.json(statement);
  }),
);

/**
 * Get billing period info.
 */
router.get(
  '/periods',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    const periods = await prisma.billingPeriod.findMany({
      orderBy: { startDate: 'desc' },
    });
    return res.json({ items: periods });
  }),
);

export default router;
