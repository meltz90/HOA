import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get(
  '/stats',
  requirePermission('dashboard.view'),
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const [
      properties,
      residents,
      openViolations,
      openWorkOrders,
      invoiceTotals,
      collectedThisMonth,
      expensesThisMonth,
      recentPayments,
      recentAnnouncements,
      upcomingMeetings,
    ] = await Promise.all([
      prisma.property.count(),
      prisma.resident.count({ where: { status: 'ACTIVE' } }),
      prisma.violation.count({ where: { status: { in: ['OPEN', 'NOTICE_SENT'] } } }),
      prisma.workOrder.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.invoice.aggregate({ _sum: { amount: true, balance: true } }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { paidAt: { gte: startOfMonth, lt: startOfNextMonth }, status: 'COMPLETED' },
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
        where: { date: { gte: startOfMonth, lt: startOfNextMonth } },
      }),
      prisma.payment.findMany({
        take: 6,
        orderBy: { paidAt: 'desc' },
        include: {
          invoice: {
            include: {
              property: { select: { id: true, code: true, address: true } },
            },
          },
        },
      }),
      prisma.announcement.findMany({
        where: { status: 'PUBLISHED' },
        take: 5,
        orderBy: { publishedAt: 'desc' },
      }),
      prisma.meeting.findMany({
        where: { scheduledAt: { gte: now }, status: 'SCHEDULED' },
        take: 5,
        orderBy: { scheduledAt: 'asc' },
      }),
    ]);

    const billed = invoiceTotals._sum.amount ?? 0;
    const outstanding = invoiceTotals._sum.balance ?? 0;
    const collected = collectedThisMonth._sum.amount ?? 0;
    const expenses = expensesThisMonth._sum.amount ?? 0;

    res.json({
      properties,
      residents,
      openViolations,
      openWorkOrders,
      billed,
      outstanding,
      collectedThisMonth: collected,
      expensesThisMonth: expenses,
      collectionRate: billed > 0 ? Math.round(((billed - outstanding) / billed) * 100) : 0,
      netThisMonth: collected - expenses,
      recentPayments,
      recentAnnouncements,
      upcomingMeetings,
    });
  }),
);

export default router;
