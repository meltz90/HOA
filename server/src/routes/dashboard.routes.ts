import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isHomeowner } from '../lib/homeownerScope.js';

const router = Router();
router.use(authenticate);

router.get(
  '/stats',
  requirePermission('dashboard.view'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const homeowner = isHomeowner(req);
    let propertyIds: string[] = [];
    if (homeowner) {
      propertyIds = (
        await prisma.homeownerProperty.findMany({
          where: { resident: { userId: req.user!.id }, assignmentStatus: 'ACTIVE' },
          select: { propertyId: true },
        })
      ).map((row) => row.propertyId);

      if (propertyIds.length === 0) {
        const resident = await prisma.resident.findUnique({
          where: { userId: req.user!.id },
          select: { propertyId: true },
        });
        if (!resident) {
          return res
            .status(404)
            .json({ message: 'No homeowner profile is linked to this account.' });
        }
        propertyIds = [resident.propertyId];
      }
    }

    const propertyWhere = homeowner ? { propertyId: { in: propertyIds } } : {};
    const paymentWhere = homeowner ? { invoice: { propertyId: { in: propertyIds } } } : {};
    const residentWhere = homeowner
      ? { status: 'ACTIVE', propertyId: { in: propertyIds } }
      : { status: 'ACTIVE' };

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
      homeowner ? propertyIds.length : prisma.property.count(),
      prisma.resident.count({ where: residentWhere }),
      prisma.violation.count({
        where: { ...propertyWhere, status: { in: ['OPEN', 'NOTICE_SENT'] } },
      }),
      prisma.workOrder.count({
        where: { ...propertyWhere, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      }),
      prisma.invoice.aggregate({ _sum: { amount: true, balance: true }, where: propertyWhere }),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          ...paymentWhere,
          paidAt: { gte: startOfMonth, lt: startOfNextMonth },
          status: 'COMPLETED',
        },
      }),
      prisma.expense.aggregate({
        _sum: { amount: true },
        where: {
          date: { gte: startOfMonth, lt: startOfNextMonth },
          ...(homeowner ? { id: '__none__' } : {}),
        },
      }),
      prisma.payment.findMany({
        where: paymentWhere,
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
