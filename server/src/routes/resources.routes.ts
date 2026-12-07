import { Router } from 'express';
import { createCrudRouter } from '../lib/crud.js';
import { prisma } from '../lib/prisma.js';
import amenityBlocksRoutes from './amenityBlocks.routes.js';
import { notifyAnnouncement } from '../lib/announcementNotifications.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  ownInvoiceWhere,
  ownPropertyRecordWhere,
  ownResidentWhere,
} from '../lib/homeownerScope.js';

const router = Router();

const userSelect = { id: true, firstName: true, lastName: true, email: true } as const;

/** Keeps the junction table in sync with the legacy primary property pointer. */
async function syncPrimaryAssignment(residentId: string, propertyId: string) {
  if (!residentId || !propertyId) return;
  await prisma.homeownerProperty.upsert({
    where: { residentId_propertyId: { residentId, propertyId } },
    update: { assignmentStatus: 'ACTIVE' },
    create: { residentId, propertyId },
  });
}

router.use(
  '/properties',
  createCrudRouter({
    model: 'property',
    readPermission: 'properties.view',
    searchFields: ['code', 'address', 'block', 'lot'],
    filterFields: ['status', 'type'],
    allowedFields: ['code', 'block', 'lot', 'address', 'type', 'status'],
    orderBy: { code: 'asc' },
  }),
);

router.use(
  '/residents',
  createCrudRouter({
    model: 'resident',
    readPermission: 'residents.view',
    searchFields: ['firstName', 'middleName', 'lastName', 'email', 'phone', 'homeownerCode'],
    filterFields: ['propertyId', 'status', 'type'],
    allowedFields: [
      'firstName',
      'middleName',
      'lastName',
      'email',
      'phone',
      'type',
      'status',
      'propertyId',
      'userId',
    ],
    include: {
      property: { select: { id: true, code: true, address: true, block: true, lot: true } },
      user: { select: { id: true, email: true, status: true } },
      homeownerProperties: {
        include: {
          property: {
            select: {
              id: true,
              code: true,
              block: true,
              lot: true,
              address: true,
              status: true,
            },
          },
        },
        orderBy: { assignedDate: 'asc' },
      },
    },
    scopeWhere: ownResidentWhere,
    afterCreate: async (record) => {
      await syncPrimaryAssignment(record.id as string, record.propertyId as string);
    },
    afterUpdate: async (record) => {
      await syncPrimaryAssignment(record.id as string, record.propertyId as string);
    },
    afterDelete: async (record) => {
      const userId = record.userId as string | null;
      if (!userId) return;
      try {
        await prisma.user.delete({ where: { id: userId } });
      } catch {
        await prisma.user
          .update({ where: { id: userId }, data: { status: 'INACTIVE' } })
          .catch(() => {});
      }
    },
  }),
);

router.use(
  '/invoices',
  createCrudRouter({
    model: 'invoice',
    readPermission: 'billing.view',
    searchFields: ['number'],
    filterFields: ['propertyId', 'status'],
    allowedFields: ['number', 'propertyId', 'amount', 'balance', 'dueDate', 'status'],
    scopeWhere: ownInvoiceWhere,
    include: {
      property: { select: { id: true, code: true, address: true } },
      payments: { orderBy: { paidAt: 'desc' } },
    },
    transformCreate: (data) => {
      const amount = Number(data.amount) || 0;
      return {
        ...data,
        number: data.number || `INV-${Date.now()}`,
        amount,
        balance: data.balance === undefined ? amount : Number(data.balance) || 0,
      };
    },
    transformUpdate: (data) => {
      const next = { ...data };
      if (next.amount !== undefined) next.amount = Number(next.amount) || 0;
      if (next.balance !== undefined) next.balance = Number(next.balance) || 0;
      return next;
    },
  }),
);

router.use(
  '/expenses',
  createCrudRouter({
    model: 'expense',
    readPermission: 'expenses.view',
    searchFields: ['category', 'vendor', 'description'],
    filterFields: ['category', 'status'],
    allowedFields: ['category', 'vendor', 'amount', 'date', 'description', 'status'],
    transformCreate: (data) => ({ ...data, amount: Number(data.amount) || 0 }),
    transformUpdate: (data) =>
      data.amount === undefined ? data : { ...data, amount: Number(data.amount) || 0 },
  }),
);

router.use(
  '/violations',
  createCrudRouter({
    model: 'violation',
    readPermission: 'violations.view',
    searchFields: ['type', 'description'],
    filterFields: ['propertyId', 'status', 'type'],
    allowedFields: [
      'propertyId',
      'type',
      'description',
      'status',
      'fineAmount',
      'issuedAt',
      'resolvedAt',
    ],
    scopeWhere: ownPropertyRecordWhere,
    include: {
      property: { select: { id: true, code: true, address: true } },
      reportedBy: { select: userSelect },
    },
    transformCreate: (data, req) => ({
      ...data,
      fineAmount: Number(data.fineAmount) || 0,
      reportedById: req.user?.id,
    }),
    transformUpdate: (data) => ({
      ...data,
      fineAmount: data.fineAmount === undefined ? undefined : Number(data.fineAmount) || 0,
      resolvedAt:
        data.status === 'RESOLVED' || data.status === 'DISMISSED'
          ? (data.resolvedAt ?? new Date())
          : data.resolvedAt,
    }),
  }),
);

router.use(
  '/work-orders',
  createCrudRouter({
    model: 'workOrder',
    readPermission: 'maintenance.view',
    searchFields: ['title', 'description'],
    filterFields: ['status', 'priority', 'propertyId', 'assignedToId'],
    allowedFields: [
      'title',
      'description',
      'category',
      'propertyId',
      'priority',
      'status',
      'assignedToId',
      'adminNotes',
      'cost',
      'completedAt',
    ],
    scopeWhere: ownPropertyRecordWhere,
    include: {
      property: { select: { id: true, code: true, address: true } },
      assignedTo: { select: userSelect },
    },
    transformCreate: (data) => ({ ...data, cost: Number(data.cost) || 0 }),
    transformUpdate: (data) => {
      const next = { ...data };
      if (next.cost !== undefined) next.cost = Number(next.cost) || 0;
      if (next.status === 'COMPLETED') next.completedAt = next.completedAt ?? new Date();
      return next;
    },
  }),
);

router.use('/amenities/:amenityId/blocks', amenityBlocksRoutes);

const AMENITY_NUMBER_FIELDS = [
  'capacity',
  'fee',
  'minDurationMinutes',
  'maxDurationMinutes',
  'advanceBookingDays',
  'maxAdvanceDays',
  'cancellationHours',
];

function withAmenityNumbers(
  data: Record<string, unknown>,
  isCreate: boolean,
): Record<string, unknown> {
  const next = { ...data };
  for (const field of AMENITY_NUMBER_FIELDS) {
    if (isCreate || next[field] !== undefined) next[field] = Number(next[field]) || 0;
  }
  if (isCreate) {
    next.minDurationMinutes = Number(next.minDurationMinutes) || 60;
    next.maxDurationMinutes = Number(next.maxDurationMinutes) || 240;
    next.maxAdvanceDays = Number(next.maxAdvanceDays) || 30;
    next.cancellationHours = Number(next.cancellationHours) || 24;
  }
  if (Array.isArray(next.operatingDays)) next.operatingDays = next.operatingDays.map(String);
  return next;
}

router.use(
  '/amenities',
  createCrudRouter({
    model: 'amenity',
    readPermission: 'amenities.view',
    searchFields: ['name', 'description', 'location'],
    filterFields: ['status'],
    allowedFields: [
      'name',
      'description',
      'location',
      'imageUrl',
      'capacity',
      'fee',
      'status',
      'operatingDays',
      'openingTime',
      'closingTime',
      'minDurationMinutes',
      'maxDurationMinutes',
      'advanceBookingDays',
      'maxAdvanceDays',
      'rules',
      'cancellationPolicy',
      'cancellationHours',
      'allowCancellation',
      'requiresApproval',
      'maintenanceNote',
    ],
    orderBy: { name: 'asc' },
    transformCreate: (data) => withAmenityNumbers(data, true),
    transformUpdate: (data) => withAmenityNumbers(data, false),
  }),
);

/** Check whether a property can be deleted (no residents, invoices, violations, work orders, reservations, or homeowner assignments). */
router.get(
  '/properties/:propertyId/can-delete',
  requirePermission('properties.manage'),
  asyncHandler(async (req, res) => {
    const [
      residents,
      invoices,
      violations,
      workOrders,
      reservations,
      homeownerProps,
    ] = await Promise.all([
      prisma.resident.count({ where: { propertyId: req.params.propertyId } }),
      prisma.invoice.count({ where: { propertyId: req.params.propertyId } }),
      prisma.violation.count({ where: { propertyId: req.params.propertyId } }),
      prisma.workOrder.count({ where: { propertyId: req.params.propertyId } }),
      prisma.reservation.count({ where: { propertyId: req.params.propertyId } }),
      prisma.homeownerProperty.count({ where: { propertyId: req.params.propertyId } }),
    ]);
    const totalCount = residents + invoices + violations + workOrders + reservations + homeownerProps;
    const canDelete = totalCount === 0;
    return res.json({
      canDelete,
      totalCount,
      reason:
        totalCount > 0
          ? `Cannot delete property: ${totalCount} dependent record(s) found (residents, invoices, violations, work orders, reservations, or property assignments). Deactivate the property instead to preserve history.`
          : null,
    });
  }),
);

/** Check whether a resident can be deleted (no reservations). */
router.get(
  '/residents/:residentId/can-delete',
  requirePermission('residents.manage'),
  asyncHandler(async (req, res) => {
    const reservationCount = await prisma.reservation.count({
      where: { residentId: req.params.residentId },
    });
    const canDelete = reservationCount === 0;
    return res.json({
      canDelete,
      activeCount: reservationCount,
      totalCount: reservationCount,
      reason:
        reservationCount > 0
          ? `${reservationCount} reservation(s) exist for this resident. Cancel or complete them first, or deactivate the resident instead.`
          : null,
    });
  }),
);

/** Check whether an invoice can be deleted (no payments). */
router.get(
  '/invoices/:invoiceId/can-delete',
  requirePermission('billing.manage'),
  asyncHandler(async (req, res) => {
    const paymentCount = await prisma.payment.count({
      where: { invoiceId: req.params.invoiceId },
    });
    const canDelete = paymentCount === 0;
    return res.json({
      canDelete,
      activeCount: paymentCount,
      totalCount: paymentCount,
      reason:
        paymentCount > 0
          ? `${paymentCount} payment(s) exist for this invoice. Remove or adjust them first, or void the invoice instead.`
          : null,
    });
  }),
);

router.use(
  '/documents',
  createCrudRouter({
    model: 'document',
    readPermission: 'documents.view',
    searchFields: ['title', 'category', 'description'],
    filterFields: ['category'],
    allowedFields: ['title', 'category', 'fileUrl', 'description'],
    include: { uploadedBy: { select: userSelect } },
    transformCreate: (data, req) => ({ ...data, uploadedById: req.user?.id }),
  }),
);

const ANNOUNCEMENT_NOTIFY_FIELDS = [
  'notifyHomeowners',
  'notifyAudience',
  'notifyResidentIds',
  'notifyProperties',
  'notifyUpdate',
];

function stripNotifyFields(data: Record<string, unknown>): Record<string, unknown> {
  const next = { ...data };
  for (const field of ANNOUNCEMENT_NOTIFY_FIELDS) delete next[field];
  return next;
}

function notifyOptions(req: any) {
  return {
    audience: String(req.body?.notifyAudience ?? 'ALL'),
    residentIds: Array.isArray(req.body?.notifyResidentIds)
      ? req.body.notifyResidentIds.map(String)
      : [],
    properties: String(req.body?.notifyProperties ?? ''),
  };
}

function wantsNotify(req: any): boolean {
  const value = req.body?.notifyHomeowners;
  return value !== false && value !== 'false';
}

function announcementScope(req: any): Record<string, unknown> | null {
  const permissions = req.user?.role.permissions ?? [];
  const canManage =
    permissions.includes('*') || permissions.includes('announcements.manage');
  return canManage ? null : { status: 'PUBLISHED' };
}

router.use(
  '/announcements',
  createCrudRouter({
    model: 'announcement',
    readPermission: 'announcements.view',
    searchFields: ['title', 'body'],
    filterFields: ['status', 'audience'],
    allowedFields: [
      'title',
      'summary',
      'body',
      'category',
      'audience',
      'pinned',
      'status',
      'imageUrl',
      'attachmentUrl',
      ...ANNOUNCEMENT_NOTIFY_FIELDS,
    ],
    include: { publishedBy: { select: userSelect } },
    scopeWhere: announcementScope,
    transformCreate: (data, req) => {
      const clean = stripNotifyFields(data);
      return {
        ...clean,
        publishedById: clean.status === 'PUBLISHED' ? req.user?.id : undefined,
        publishedAt: clean.status === 'PUBLISHED' ? new Date() : undefined,
      };
    },
    transformUpdate: (data, req, previous) => {
      const clean = stripNotifyFields(data);
      if (clean.status !== 'PUBLISHED') return clean;
      return {
        ...clean,
        publishedById: (previous.publishedById as string | null) ?? req.user?.id,
        publishedAt: (previous.publishedAt as Date | null) ?? new Date(),
      };
    },
    afterCreate: async (record, req) => {
      if (record.status === 'PUBLISHED' && wantsNotify(req)) {
        await notifyAnnouncement(
          record as { id: string; title: string; audience: string },
          notifyOptions(req),
        );
      }
    },
    afterUpdate: async (record, req, previous) => {
      const justPublished =
        previous.status !== 'PUBLISHED' && record.status === 'PUBLISHED';
      const explicitUpdate = Boolean(req.body?.notifyUpdate);
      if (
        record.status === 'PUBLISHED' &&
        wantsNotify(req) &&
        (justPublished || explicitUpdate)
      ) {
        await notifyAnnouncement(
          record as { id: string; title: string; audience: string },
          notifyOptions(req),
        );
      }
    },
  }),
);

router.use(
  '/meetings',
  createCrudRouter({
    model: 'meeting',
    readPermission: 'meetings.view',
    searchFields: ['title', 'location', 'description'],
    filterFields: ['status'],
    allowedFields: ['title', 'description', 'scheduledAt', 'location', 'status', 'minutes'],
    orderBy: { scheduledAt: 'desc' },
  }),
);

function withNetPay(data: Record<string, unknown>): Record<string, unknown> {
  const next = { ...data };
  if (next.daysWorked !== undefined) next.daysWorked = Number(next.daysWorked) || 0;
  if (next.dailyRate !== undefined) next.dailyRate = Number(next.dailyRate) || 0;
  if (next.cashAdvanceDeduction !== undefined) {
    next.cashAdvanceDeduction = Number(next.cashAdvanceDeduction) || 0;
  }
  if (
    next.daysWorked !== undefined &&
    next.dailyRate !== undefined &&
    next.cashAdvanceDeduction !== undefined
  ) {
    next.netPay =
      Number(next.daysWorked) * Number(next.dailyRate) - Number(next.cashAdvanceDeduction);
  }
  return next;
}

router.use(
  '/workforce',
  createCrudRouter({
    model: 'workforceRecord',
    readPermission: 'workforce.view',
    searchFields: ['employeeName', 'role', 'shift'],
    filterFields: ['attendanceStatus', 'role'],
    allowedFields: [
      'employeeName',
      'role',
      'shift',
      'timeIn',
      'timeOut',
      'attendanceStatus',
      'daysWorked',
      'dailyRate',
      'cashAdvanceDeduction',
    ],
    orderBy: { employeeName: 'asc' },
    transformCreate: withNetPay,
    transformUpdate: withNetPay,
  }),
);

export default router;
