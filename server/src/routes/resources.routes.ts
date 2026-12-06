import { Router } from 'express';
import { createCrudRouter } from '../lib/crud.js';

const router = Router();

const userSelect = { id: true, firstName: true, lastName: true, email: true } as const;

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
    searchFields: ['firstName', 'lastName', 'email', 'phone'],
    filterFields: ['propertyId', 'status', 'type'],
    allowedFields: [
      'firstName',
      'lastName',
      'email',
      'phone',
      'type',
      'status',
      'propertyId',
      'userId',
    ],
    include: { property: { select: { id: true, code: true, address: true } } },
  }),
);

router.use(
  '/assessments',
  createCrudRouter({
    model: 'assessment',
    readPermission: 'billing.view',
    searchFields: ['title', 'period', 'description'],
    filterFields: ['status', 'period'],
    allowedFields: ['title', 'description', 'amount', 'dueDate', 'period', 'status'],
    transformCreate: (data) => ({ ...data, amount: Number(data.amount) || 0 }),
    transformUpdate: (data) =>
      data.amount === undefined ? data : { ...data, amount: Number(data.amount) || 0 },
  }),
);

router.use(
  '/invoices',
  createCrudRouter({
    model: 'invoice',
    readPermission: 'billing.view',
    searchFields: ['number'],
    filterFields: ['propertyId', 'status', 'assessmentId'],
    allowedFields: ['number', 'propertyId', 'assessmentId', 'amount', 'balance', 'dueDate', 'status'],
    include: {
      property: { select: { id: true, code: true, address: true } },
      assessment: { select: { id: true, title: true } },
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
