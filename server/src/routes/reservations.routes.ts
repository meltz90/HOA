import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { RESERVATIONS_DIR, ensureReservationsDir } from '../lib/reservationStorage.js';
import { isAllowedFormFile } from '../lib/formStorage.js';
import {
  findBlock,
  findConflicts,
  getAvailability,
  isDateOnly,
  lockAmenity,
  parseDateTime,
  serializeReservation,
  timeString,
  validateAmenityRules,
} from '../lib/reservations.js';
import { sendReservationEmail } from '../lib/mailer.js';

const router = Router();
router.use(authenticate);
ensureReservationsDir();

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RESERVATIONS_DIR),
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `reservation-${Date.now()}-${randomUUID().slice(0, 8)}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (isAllowedFormFile(file.originalname, file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error('Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG'));
  },
});

function optionalUpload(req: any, res: any, next: any) {
  upload.single('attachment')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ message: 'Attachment is too large (maximum 10 MB)' });
      return;
    }
    res.status(400).json({
      message: error instanceof Error ? error.message : 'Unable to upload attachment',
    });
  });
}

async function discardFile(file: Express.Multer.File | undefined) {
  if (!file) return;
  await unlink(file.path).catch(() => {});
}

function canManage(req: any): boolean {
  const permissions = req.user?.role.permissions ?? [];
  return permissions.includes('*') || permissions.includes('amenities.manage');
}

const listInclude = {
  amenity: { select: { id: true, name: true } },
  resident: { select: { firstName: true, lastName: true, homeownerCode: true, userId: true } },
  property: { select: { id: true, code: true, block: true, lot: true } },
  approvedBy: { select: { firstName: true, lastName: true } },
} as const;

const detailInclude = {
  ...listInclude,
  logs: {
    include: { performedBy: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

async function logAction(
  reservationId: string,
  action: string,
  previousStatus: string | null,
  newStatus: string | null,
  remarks: string | null,
  performedById?: string,
) {
  await prisma.amenityReservationLog.create({
    data: {
      reservationId,
      action,
      previousStatus,
      newStatus,
      remarks,
      performedById: performedById ?? null,
    },
  });
}

async function emailStatus(reservationId: string, status: string, remarks?: string | null) {
  const row = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { amenity: true, resident: { include: { user: true } } },
  });
  const to = row?.resident.user?.email;
  if (!row || !to) return;
  await sendReservationEmail({
    to,
    name: `${row.resident.firstName} ${row.resident.lastName}`.trim(),
    reference: row.reference,
    amenity: row.amenity.name,
    date: row.startTime.toLocaleDateString(),
    time: `${timeString(row.startTime)} – ${timeString(row.endTime)}`,
    status,
    remarks,
  }).catch(() => {});
}

function newReference(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `RSV-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
}

async function ownsReservation(req: any, residentId: string): Promise<boolean> {
  const resident = await prisma.resident.findUnique({
    where: { userId: req.user!.id },
    select: { id: true },
  });
  return resident?.id === residentId;
}

/** Amenity availability for a date and optional duration. */
router.get(
  '/availability',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const amenityId = String(req.query.amenityId ?? '');
    const date = String(req.query.date ?? '');
    const duration = Number(req.query.duration) || undefined;
    if (!isDateOnly(date)) {
      return res.status(400).json({ message: 'Choose a valid reservation date' });
    }
    const amenity = await prisma.amenity.findUnique({ where: { id: amenityId } });
    if (!amenity) return res.status(404).json({ message: 'Amenity not found' });
    return res.json(await getAvailability(amenity, date, duration));
  }),
);

/** Reservations belonging to the signed-in homeowner. */
router.get(
  '/mine',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const resident = await prisma.resident.findUnique({ where: { userId: req.user!.id } });
    if (!resident) return res.json({ items: [] });
    const items = await prisma.reservation.findMany({
      where: { residentId: resident.id },
      include: detailInclude,
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ items: items.map(serializeReservation) });
  }),
);

/** Admin/staff reservation listing with filters and summary counts. */
router.get(
  '/',
  requirePermission('reservations.manage'),
  asyncHandler(async (req, res) => {
    const status = String(req.query.status ?? '').trim();
    const amenityId = String(req.query.amenityId ?? '').trim();
    const date = String(req.query.date ?? '').trim();
    const q = String(req.query.q ?? '').trim();
    const direction: 'asc' | 'desc' = req.query.sortDir === 'asc' ? 'asc' : 'desc';
    const sortKey = String(req.query.sortBy ?? 'createdAt');

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (amenityId) where.amenityId = amenityId;
    if (isDateOnly(date)) {
      const start = new Date(`${date}T00:00:00`);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      where.startTime = { gte: start, lt: end };
    }
    if (q) {
      where.OR = [
        { reference: { contains: q, mode: 'insensitive' } },
        {
          resident: {
            is: {
              OR: [
                { firstName: { contains: q, mode: 'insensitive' } },
                { lastName: { contains: q, mode: 'insensitive' } },
                { homeownerCode: { contains: q, mode: 'insensitive' } },
              ],
            },
          },
        },
        {
          property: {
            is: {
              OR: [
                { block: { contains: q, mode: 'insensitive' } },
                { lot: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            },
          },
        },
        { amenity: { is: { name: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const orderBy =
      sortKey === 'date'
        ? { startTime: direction }
        : sortKey === 'status'
          ? { status: direction }
          : sortKey === 'amenity'
            ? { amenity: { name: direction } }
            : sortKey === 'homeowner'
              ? { resident: { lastName: direction } }
              : { createdAt: direction };

    const [items, grouped] = await Promise.all([
      prisma.reservation.findMany({
        where,
        include: listInclude,
        orderBy,
        take: 500,
      }),
      prisma.reservation.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    const summary: Record<string, number> = {
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
      completed: 0,
    };
    for (const group of grouped) {
      summary.total += group._count._all;
      const key = group.status.toLowerCase();
      if (key in summary) summary[key] = group._count._all;
    }

    return res.json({
      items: items.map(serializeReservation),
      total: items.length,
      summary,
    });
  }),
);

/** Submit a reservation request (homeowner only). */
router.post(
  '/',
  requirePermission('amenities.view'),
  optionalUpload,
  asyncHandler(async (req, res) => {
    const file = req.file;
    const resident = await prisma.resident.findUnique({ where: { userId: req.user!.id } });
    if (!resident) {
      await discardFile(file);
      return res
        .status(403)
        .json({ message: 'Only homeowner accounts can submit reservation requests.' });
    }

    const amenityId = String(req.body.amenityId ?? '');
    const propertyId = String(req.body.propertyId ?? '');
    const date = String(req.body.date ?? '');
    const startTime = String(req.body.startTime ?? '');
    const endTime = String(req.body.endTime ?? '');
    const purpose = String(req.body.purpose ?? '').trim();
    const guestCount = Number(req.body.guestCount) || 0;
    const specialRequests = String(req.body.specialRequests ?? '').trim() || null;

    if (!purpose) {
      await discardFile(file);
      return res.status(400).json({ message: 'Enter the purpose of the reservation' });
    }

    const amenity = await prisma.amenity.findUnique({ where: { id: amenityId } });
    if (!amenity) {
      await discardFile(file);
      return res.status(404).json({ message: 'Amenity not found' });
    }

    const start = parseDateTime(date, startTime);
    const end = parseDateTime(date, endTime);
    if (!start || !end) {
      await discardFile(file);
      return res.status(400).json({ message: 'Choose a valid date and time range' });
    }

    const property = await prisma.homeownerProperty.findFirst({
      where: { residentId: resident.id, propertyId, assignmentStatus: 'ACTIVE' },
    });
    if (!property) {
      await discardFile(file);
      return res
        .status(403)
        .json({ message: 'Choose one of the properties assigned to your account.' });
    }

    const ruleError = validateAmenityRules(amenity, start, end, guestCount);
    if (ruleError) {
      await discardFile(file);
      return res.status(400).json({ message: ruleError });
    }

    const reference = newReference();
    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        await lockAmenity(tx, amenity.id);

        const block = await findBlock(tx, amenity.id, start, end);
        if (block) {
          throw new HttpError(
            409,
            `This amenity is blocked for maintenance: ${block.reason ?? 'unavailable'}.`,
          );
        }
        const conflicts = await findConflicts(tx, amenity.id, start, end);
        if (conflicts.length > 0) {
          throw new HttpError(409, 'That time slot was just taken. Choose another time.');
        }

        return tx.reservation.create({
          data: {
            reference,
            amenityId: amenity.id,
            residentId: resident.id,
            propertyId,
            startTime: start,
            endTime: end,
            purpose,
            guestCount,
            specialRequests,
            attachmentPath: file?.path ?? null,
            attachmentName: file?.originalname ?? null,
            status: 'PENDING',
            fee: amenity.fee,
          },
          include: detailInclude,
        });
      });
    } catch (error) {
      await discardFile(file);
      if (error instanceof HttpError) {
        return res.status(error.status).json({ message: error.message });
      }
      throw error;
    }

    await logAction(created.id, 'SUBMITTED', null, 'PENDING', purpose, req.user!.id);
    created = await prisma.reservation.findUniqueOrThrow({
      where: { id: created.id },
      include: detailInclude,
    });
    return res.status(201).json(serializeReservation(created));
  }),
);

/** Reservation details: owner or authorized staff. */
router.get(
  '/:id',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const row = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: detailInclude,
    });
    if (!row) return res.status(404).json({ message: 'Reservation not found' });
    if (!canManage(req) && row.resident.userId !== req.user!.id) {
      return res.status(403).json({ message: 'You cannot view this reservation.' });
    }
    return res.json(serializeReservation(row));
  }),
);

/** Download the optional supporting document. */
router.get(
  '/:id/attachment',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const row = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: { resident: { select: { userId: true } } },
    });
    if (!row || !row.attachmentPath) {
      return res.status(404).json({ message: 'Attachment not found' });
    }
    if (!canManage(req) && row.resident.userId !== req.user!.id) {
      return res.status(403).json({ message: 'You cannot access this attachment.' });
    }
    if (row.attachmentName) return res.download(row.attachmentPath, row.attachmentName);
    return res.download(row.attachmentPath);
  }),
);

/** Approve a pending request. */
router.post(
  '/:id/approve',
  requirePermission('reservations.manage'),
  asyncHandler(async (req, res) => {
    const remarks = String(req.body?.remarks ?? '').trim() || null;
    const row = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    if (!row) return res.status(404).json({ message: 'Reservation not found' });
    if (await ownsReservation(req, row.residentId)) {
      return res
        .status(403)
        .json({ message: 'You cannot approve or reject your own reservation.' });
    }
    if (row.status !== 'PENDING') {
      return res.status(400).json({ message: 'Only pending reservations can be approved.' });
    }

    try {
      await prisma.$transaction(async (tx) => {
        await lockAmenity(tx, row.amenityId);
        const block = await findBlock(tx, row.amenityId, row.startTime, row.endTime);
        if (block) {
          throw new HttpError(
            409,
            `This amenity is blocked for maintenance: ${block.reason ?? 'unavailable'}.`,
          );
        }
        const conflicts = await findConflicts(
          tx,
          row.amenityId,
          row.startTime,
          row.endTime,
          row.id,
        );
        if (conflicts.length > 0) {
          throw new HttpError(409, 'Another reservation already occupies this time slot.');
        }
        await tx.reservation.update({
          where: { id: row.id },
          data: { status: 'APPROVED', approvedById: req.user!.id, approvedAt: new Date() },
        });
        await tx.amenityReservationLog.create({
          data: {
            reservationId: row.id,
            action: 'APPROVED',
            previousStatus: 'PENDING',
            newStatus: 'APPROVED',
            remarks,
            performedById: req.user!.id,
          },
        });
      });
    } catch (error) {
      if (error instanceof HttpError) {
        return res.status(error.status).json({ message: error.message });
      }
      throw error;
    }

    void emailStatus(row.id, 'Approved', remarks);
    const updated = await prisma.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: detailInclude,
    });
    return res.json(serializeReservation(updated));
  }),
);

/** Reject a pending request. */
router.post(
  '/:id/reject',
  requirePermission('reservations.manage'),
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason ?? '').trim();
    if (!reason) return res.status(400).json({ message: 'A rejection reason is required.' });

    const row = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    if (!row) return res.status(404).json({ message: 'Reservation not found' });
    if (await ownsReservation(req, row.residentId)) {
      return res
        .status(403)
        .json({ message: 'You cannot approve or reject your own reservation.' });
    }
    if (row.status !== 'PENDING') {
      return res.status(400).json({ message: 'Only pending reservations can be rejected.' });
    }

    await prisma.$transaction([
      prisma.reservation.update({
        where: { id: row.id },
        data: { status: 'REJECTED', rejectionReason: reason },
      }),
      prisma.amenityReservationLog.create({
        data: {
          reservationId: row.id,
          action: 'REJECTED',
          previousStatus: 'PENDING',
          newStatus: 'REJECTED',
          remarks: reason,
          performedById: req.user!.id,
        },
      }),
    ]);

    void emailStatus(row.id, 'Rejected', reason);
    const updated = await prisma.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: detailInclude,
    });
    return res.json(serializeReservation(updated));
  }),
);

/** Cancel a reservation. Homeowners follow the amenity cancellation policy. */
router.post(
  '/:id/cancel',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const reason = String(req.body?.reason ?? '').trim();
    const row = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: { amenity: true, resident: true },
    });
    if (!row) return res.status(404).json({ message: 'Reservation not found' });

    const manage = canManage(req);
    const isOwner = await ownsReservation(req, row.residentId);
    if (!manage && !isOwner) {
      return res.status(403).json({ message: 'You cannot cancel this reservation.' });
    }
    if (!['PENDING', 'APPROVED'].includes(row.status)) {
      return res
        .status(400)
        .json({ message: 'Only pending or approved reservations can be cancelled.' });
    }

    if (isOwner) {
      if (row.status === 'APPROVED') {
        if (!row.amenity.allowCancellation) {
          return res
            .status(400)
            .json({ message: 'Cancellation of approved reservations is not allowed.' });
        }
        const hoursBefore = (row.startTime.getTime() - Date.now()) / 3600000;
        if (hoursBefore < row.amenity.cancellationHours) {
          return res.status(400).json({
            message: `Approved reservations must be cancelled at least ${row.amenity.cancellationHours} hours before the start time.`,
          });
        }
      }
      if (!reason) {
        return res
          .status(400)
          .json({ message: 'Enter a reason for cancelling the reservation.' });
      }
    } else if (!reason) {
      return res.status(400).json({ message: 'A cancellation reason is required.' });
    }

    const finalReason = reason || 'Cancelled by homeowner';
    await prisma.$transaction([
      prisma.reservation.update({
        where: { id: row.id },
        data: { status: 'CANCELLED', cancellationReason: finalReason },
      }),
      prisma.amenityReservationLog.create({
        data: {
          reservationId: row.id,
          action: 'CANCELLED',
          previousStatus: row.status,
          newStatus: 'CANCELLED',
          remarks: finalReason,
          performedById: req.user!.id,
        },
      }),
    ]);

    void emailStatus(row.id, 'Cancelled', finalReason);
    const updated = await prisma.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: detailInclude,
    });
    return res.json(serializeReservation(updated));
  }),
);

/** Mark an approved reservation as completed. */
router.post(
  '/:id/complete',
  requirePermission('reservations.manage'),
  asyncHandler(async (req, res) => {
    const remarks = String(req.body?.remarks ?? '').trim() || null;
    const row = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    if (!row) return res.status(404).json({ message: 'Reservation not found' });
    if (row.status !== 'APPROVED') {
      return res.status(400).json({ message: 'Only approved reservations can be completed.' });
    }

    await prisma.$transaction([
      prisma.reservation.update({ where: { id: row.id }, data: { status: 'COMPLETED' } }),
      prisma.amenityReservationLog.create({
        data: {
          reservationId: row.id,
          action: 'COMPLETED',
          previousStatus: 'APPROVED',
          newStatus: 'COMPLETED',
          remarks,
          performedById: req.user!.id,
        },
      }),
    ]);

    const updated = await prisma.reservation.findUniqueOrThrow({
      where: { id: row.id },
      include: detailInclude,
    });
    return res.json(serializeReservation(updated));
  }),
);

export default router;
