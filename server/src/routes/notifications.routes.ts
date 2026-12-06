import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

type NotificationType = 'billing' | 'reservation' | 'request' | 'complaint';

interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  detail: string;
  status: string;
  link: string;
  createdAt: string;
}

const router = Router();
router.use(authenticate);

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  maximumFractionDigits: 0,
});

const shortDate = (value: Date) =>
  value.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

/**
 * The notification bell surfaces items that still need attention:
 * unpaid invoices, pending reservations, open service requests, and open
 * complaints (violations). Only modules the signed-in user can view are read.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const permissions = req.user?.role.permissions ?? [];
    const can = (permission: string) =>
      permissions.includes('*') || permissions.includes(permission);
    const take = 25;

    const [invoices, reservations, workOrders, violations] = await Promise.all([
      can('billing.view')
        ? prisma.invoice.findMany({
            where: { status: { in: ['UNPAID', 'PARTIAL', 'OVERDUE'] } },
            orderBy: [{ createdAt: 'desc' }, { dueDate: 'asc' }],
            take,
            include: { property: { select: { code: true } } },
          })
        : Promise.resolve([]),
      can('amenities.view')
        ? prisma.reservation.findMany({
            where: { status: 'PENDING' },
            orderBy: { createdAt: 'desc' },
            take,
            include: {
              amenity: { select: { name: true } },
              resident: { select: { firstName: true, lastName: true } },
            },
          })
        : Promise.resolve([]),
      can('maintenance.view')
        ? prisma.workOrder.findMany({
            where: { status: 'OPEN' },
            orderBy: { createdAt: 'desc' },
            take,
            include: { property: { select: { code: true } } },
          })
        : Promise.resolve([]),
      can('violations.view')
        ? prisma.violation.findMany({
            where: { status: 'OPEN' },
            orderBy: { issuedAt: 'desc' },
            take,
            include: { property: { select: { code: true } } },
          })
        : Promise.resolve([]),
    ]);

    const items: NotificationItem[] = [];

    for (const invoice of invoices) {
      const outstanding = invoice.balance > 0 ? invoice.balance : invoice.amount;
      items.push({
        id: `billing-${invoice.id}`,
        type: 'billing',
        title: `Invoice ${invoice.number}`,
        detail: `${invoice.property?.code ? `${invoice.property.code} · ` : ''}${
          outstanding > 0 ? `${money.format(outstanding)} · ` : ''
        }due ${shortDate(invoice.dueDate)}`,
        status: invoice.status,
        link: '/billing/invoices',
        createdAt: invoice.createdAt.toISOString(),
      });
    }

    for (const reservation of reservations) {
      items.push({
        id: `reservation-${reservation.id}`,
        type: 'reservation',
        title: `Reservation · ${reservation.amenity?.name ?? 'Amenity'}`,
        detail: `${reservation.resident?.firstName ?? ''} ${
          reservation.resident?.lastName ?? ''
        } · ${shortDate(reservation.startTime)}`.trim(),
        status: reservation.status,
        link: '/reservations',
        createdAt: reservation.createdAt.toISOString(),
      });
    }

    for (const workOrder of workOrders) {
      items.push({
        id: `request-${workOrder.id}`,
        type: 'request',
        title: workOrder.title,
        detail: `${workOrder.property?.code ?? 'Community'} · ${workOrder.category}`,
        status: workOrder.priority,
        link: '/maintenance',
        createdAt: workOrder.createdAt.toISOString(),
      });
    }

    for (const violation of violations) {
      items.push({
        id: `complaint-${violation.id}`,
        type: 'complaint',
        title: `Violation · ${violation.type}`,
        detail: `${violation.property?.code ?? 'Property'} · ${shortDate(violation.issuedAt)}`,
        status: violation.status,
        link: '/violations',
        createdAt: violation.createdAt.toISOString(),
      });
    }

    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ items, generatedAt: new Date().toISOString() });
  }),
);

export default router;
