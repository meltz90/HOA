import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ownInvoiceWhere, ownPropertyRecordWhere } from '../lib/homeownerScope.js';

type NotificationType = 'billing' | 'reservation' | 'request' | 'complaint' | 'announcement';

interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  detail: string;
  status: string;
  link: string;
  createdAt: string;
  /** Present for persisted in-app notifications. */
  notificationId?: string;
  isRead?: boolean;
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

const shortTime = (value: Date) =>
  value.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });

/**
 * The notification bell surfaces items that still need attention plus
 * reservation status updates for the signed-in homeowner. Only modules the
 * user can view are read, and homeowner results are scoped to their records.
 */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const permissions = req.user?.role.permissions ?? [];
    const can = (permission: string) =>
      permissions.includes('*') || permissions.includes(permission);
    const take = 25;
    const isHomeowner = req.user?.role.name === 'Homeowner';

    const resident = isHomeowner
      ? await prisma.resident.findUnique({
          where: { userId: req.user!.id },
          select: { id: true },
        })
      : null;

    const [
      invoices,
      pendingReservations,
      workOrders,
      violations,
      reservationLogs,
      upcoming,
      announcementNotifications,
    ] = await Promise.all([
        can('billing.view')
          ? prisma.invoice.findMany({
              where: {
                status: { in: ['UNPAID', 'PARTIAL', 'OVERDUE'] },
                ...(ownInvoiceWhere(req) ?? {}),
              },
              orderBy: [{ createdAt: 'desc' }, { dueDate: 'asc' }],
              take,
              include: { property: { select: { code: true } } },
            })
          : Promise.resolve([]),
        can('reservations.manage')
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
              where: { status: 'OPEN', ...(ownPropertyRecordWhere(req) ?? {}) },
              orderBy: { createdAt: 'desc' },
              take,
              include: { property: { select: { code: true } } },
            })
          : Promise.resolve([]),
        can('violations.view')
          ? prisma.violation.findMany({
              where: { status: 'OPEN', ...(ownPropertyRecordWhere(req) ?? {}) },
              orderBy: { issuedAt: 'desc' },
              take,
              include: { property: { select: { code: true } } },
            })
          : Promise.resolve([]),
        resident
          ? prisma.amenityReservationLog.findMany({
              where: {
                reservation: { residentId: resident.id },
                action: { in: ['APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'] },
              },
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: { reservation: { include: { amenity: { select: { name: true } } } } },
            })
          : Promise.resolve([]),
        resident
          ? prisma.reservation.findMany({
              where: {
                residentId: resident.id,
                status: 'APPROVED',
                startTime: {
                  gte: new Date(),
                  lte: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
                },
              },
              include: { amenity: { select: { name: true } } },
              orderBy: { startTime: 'asc' },
              take: 5,
            })
          : Promise.resolve([]),
        prisma.notification.findMany({
          where: { userId: req.user!.id },
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: { announcement: { select: { id: true, title: true, status: true } } },
        }),
      ]);

    const items: NotificationItem[] = [];

    for (const notification of announcementNotifications) {
      items.push({
        id: `notification-${notification.id}`,
        notificationId: notification.id,
        isRead: notification.isRead,
        type: 'announcement',
        title: notification.title,
        detail: notification.announcement
          ? `${notification.message} · ${notification.announcement.title}`
          : notification.message,
        status: notification.isRead ? 'READ' : 'UNREAD',
        link: notification.announcementId
          ? `/announcements/${notification.announcementId}`
          : '/announcements',
        createdAt: notification.createdAt.toISOString(),
      });
    }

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

    for (const reservation of pendingReservations) {
      items.push({
        id: `reservation-${reservation.id}`,
        type: 'reservation',
        title: `Reservation request · ${reservation.amenity?.name ?? 'Amenity'}`,
        detail: `${reservation.resident?.firstName ?? ''} ${
          reservation.resident?.lastName ?? ''
        } · ${shortDate(reservation.startTime)} ${shortTime(reservation.startTime)}`.trim(),
        status: reservation.status,
        link: '/amenities/reservations',
        createdAt: reservation.createdAt.toISOString(),
      });
    }

    for (const log of reservationLogs) {
      const reservation = log.reservation;
      items.push({
        id: `reslog-${log.id}`,
        type: 'reservation',
        title: `Reservation ${log.newStatus?.toLowerCase() ?? log.action} · ${
          reservation.amenity?.name ?? 'Amenity'
        }`,
        detail: `${reservation.reference ?? ''} · ${shortDate(reservation.startTime)} ${shortTime(
          reservation.startTime,
        )}–${shortTime(reservation.endTime)}${log.remarks ? ` · ${log.remarks}` : ''}`,
        status: log.newStatus ?? log.action,
        link: '/amenities',
        createdAt: log.createdAt.toISOString(),
      });
    }

    for (const reservation of upcoming) {
      items.push({
        id: `resupcoming-${reservation.id}`,
        type: 'reservation',
        title: `Upcoming · ${reservation.amenity?.name ?? 'Amenity'}`,
        detail: `${reservation.reference ?? ''} · ${shortDate(reservation.startTime)} ${shortTime(
          reservation.startTime,
        )}–${shortTime(reservation.endTime)}`,
        status: 'APPROVED',
        link: '/amenities',
        createdAt: reservation.updatedAt.toISOString(),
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

/** Mark one persisted notification as read. */
router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const row = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!row || row.userId !== req.user!.id) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    const updated = await prisma.notification.update({
      where: { id: row.id },
      data: { isRead: true, readAt: row.readAt ?? new Date() },
    });
    return res.json({ id: updated.id, isRead: updated.isRead, readAt: updated.readAt });
  }),
);

/** Mark every notification of the signed-in user as read. */
router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const result = await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return res.json({ updated: result.count });
  }),
);

/** Delivery history for administrators. */
router.get(
  '/audit',
  requirePermission('announcements.manage'),
  asyncHandler(async (req, res) => {
    const announcementId = String(req.query.announcementId ?? '').trim();
    const items = await prisma.notificationDeliveryLog.findMany({
      where: announcementId ? { announcementId } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return res.json({ items });
  }),
);

export default router;
