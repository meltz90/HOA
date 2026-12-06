import { Router } from 'express';
import { createCrudRouter } from '../lib/crud.js';
import { prisma } from '../lib/prisma.js';
import {
  ownInvoiceWhere,
  ownPropertyRecordWhere,
  ownReservationWhere,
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

router.use(
  '/amenities',
  createCrudRouter({
    model: 'amenity',
    readPermission: 'amenities.view',
    searchFields: ['name', 'description'],
    filterFields: ['status'],
    allowedFields: ['name', 'description', 'capacity', 'fee', 'status'],
    orderBy: { name: 'asc' },
    transformCreate: (data) => ({
      ...data,
      capacity: Number(data.capacity) || 0,
      fee: Number(data.fee) || 0,
    }),
    transformUpdate: (data) => ({
      ...data,
      capacity: data.capacity === undefined ? undefined : Number(data.capacity) || 0,
      fee: data.fee === undefined ? undefined : Number(data.fee) || 0,
    }),
  }),
);

router.use(
  '/reservations',
  createCrudRouter({
    model: 'reservation',
    readPermission: 'amenities.view',
    searchFields: ['status'],
    filterFields: ['amenityId', 'residentId', 'status'],
    allowedFields: ['amenityId', 'residentId', 'startTime', 'endTime', 'status', 'fee'],
    scopeWhere: ownReservationWhere,
    include: {
      amenity: { select: { id: true, name: true } },
      resident: { select: { id: true, firstName: true, lastName: true } },
    },
    transformCreate: (data) => ({ ...data, fee: Number(data.fee) || 0 }),
    transformUpdate: (data) =>
      data.fee === undefined ? data : { ...data, fee: Number(data.fee) || 0 },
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

router.use(
  '/announcements',
  createCrudRouter({
    model: 'announcement',
    readPermission: 'announcements.view',
    searchFields: ['title', 'body'],
    filterFields: ['status', 'audience'],
    allowedFields: ['title', 'summary', 'body', 'category', 'audience', 'pinned', 'status'],
    include: { publishedBy: { select: userSelect } },
    transformCreate: (data, req) => ({
      ...data,
      publishedById: data.status === 'PUBLISHED' ? req.user?.id : undefined,
      publishedAt: data.status === 'PUBLISHED' ? new Date() : undefined,
    }),
    transformUpdate: (data, req) =>
      data.status === 'PUBLISHED'
        ? { ...data, publishedById: req.user?.id, publishedAt: new Date() }
        : data,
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
