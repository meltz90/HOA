import type { Amenity, Prisma, Reservation } from '@prisma/client';
import { prisma } from './prisma.js';

type Db = Prisma.TransactionClient | typeof prisma;

export const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
export const ACTIVE_RESERVATION_STATUSES = ['PENDING', 'APPROVED'];
export const RESERVATION_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'];

const SLOT_STEP_MINUTES = 30;

export function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
}

export function parseDateTime(date: string, time: string): Date | null {
  if (!isDateOnly(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? null : value;
}

export function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function timeString(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function dateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function dayCode(date: Date): string {
  return DAY_CODES[date.getDay()];
}

export function isReservationDay(amenity: Amenity, date: Date): boolean {
  if (amenity.operatingDays.length === 0) return true;
  return amenity.operatingDays.includes(dayCode(date));
}

export function withinOperatingHours(amenity: Amenity, start: Date, end: Date): boolean {
  const open = minutesOfDay(amenity.openingTime);
  const close = minutesOfDay(amenity.closingTime);
  const startMinutes = start.getHours() * 60 + start.getMinutes();
  const endMinutes = end.getHours() * 60 + end.getMinutes();
  return startMinutes >= open && endMinutes <= close && endMinutes > startMinutes;
}

export function durationMinutes(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

/** Validates a requested slot against the amenity rules. Returns an error message or null. */
export function validateAmenityRules(
  amenity: Amenity,
  start: Date,
  end: Date,
  guestCount: number,
): string | null {
  if (amenity.status !== 'AVAILABLE') {
    return `${amenity.name} is not available for reservations right now.`;
  }
  if (end <= start) return 'The end time must be after the start time.';
  if (!isReservationDay(amenity, start)) {
    return `${amenity.name} is closed on ${dayCode(start)}.`;
  }
  if (!withinOperatingHours(amenity, start, end)) {
    return `Reservations must be between ${amenity.openingTime} and ${amenity.closingTime}.`;
  }
  const duration = durationMinutes(start, end);
  if (duration < amenity.minDurationMinutes) {
    return `The minimum reservation duration is ${amenity.minDurationMinutes} minutes.`;
  }
  if (duration > amenity.maxDurationMinutes) {
    return `The maximum reservation duration is ${amenity.maxDurationMinutes} minutes.`;
  }
  if (amenity.capacity > 0 && guestCount > amenity.capacity) {
    return `The maximum capacity for ${amenity.name} is ${amenity.capacity} guests.`;
  }
  const now = new Date();
  if (start <= now) return 'Choose a future date and time.';
  const earliest = new Date(now);
  earliest.setDate(earliest.getDate() + amenity.advanceBookingDays);
  if (start < earliest) {
    return `Reservations require at least ${amenity.advanceBookingDays} day(s) advance notice.`;
  }
  const latest = new Date(now);
  latest.setDate(latest.getDate() + amenity.maxAdvanceDays);
  if (start > latest) {
    return `Reservations can only be booked up to ${amenity.maxAdvanceDays} days in advance.`;
  }
  return null;
}

export async function findBlock(
  db: Db,
  amenityId: string,
  start: Date,
  end: Date,
) {
  return db.amenityBlock.findFirst({
    where: { amenityId, startDate: { lt: end }, endDate: { gt: start } },
    orderBy: { startDate: 'asc' },
  });
}

export async function findConflicts(
  db: Db,
  amenityId: string,
  start: Date,
  end: Date,
  excludeReservationId?: string,
) {
  return db.reservation.findMany({
    where: {
      amenityId,
      status: { in: ACTIVE_RESERVATION_STATUSES },
      startTime: { lt: end },
      endTime: { gt: start },
      ...(excludeReservationId ? { id: { not: excludeReservationId } } : {}),
    },
    include: {
      resident: { select: { firstName: true, lastName: true, homeownerCode: true } },
      property: { select: { block: true, lot: true, code: true } },
    },
    orderBy: { startTime: 'asc' },
  });
}

/** Serializes booking checks per amenity inside a transaction. */
export async function lockAmenity(tx: Prisma.TransactionClient, amenityId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${amenityId}))`;
}

export interface AvailabilitySlot {
  start: string;
  end: string;
  available: boolean;
  reason?: string;
}

export interface AvailabilityResult {
  amenity: Amenity;
  date: string;
  duration: number;
  available: boolean;
  reason?: string;
  slots: AvailabilitySlot[];
  busy: Array<{
    id: string;
    reference: string | null;
    start: string;
    end: string;
    status: string;
    homeowner: string;
  }>;
  blocked: Array<{ id: string; start: string; end: string; reason: string | null }>;
}

/** Computes operating slots and conflicts for one amenity/date/duration. */
export async function getAvailability(
  amenity: Amenity,
  date: string,
  requestedDuration?: number,
): Promise<AvailabilityResult> {
  const dayStart = parseDateTime(date, '00:00')!;
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);

  const duration = Math.min(
    Math.max(requestedDuration ?? amenity.minDurationMinutes, amenity.minDurationMinutes),
    amenity.maxDurationMinutes,
  );

  const [blocks, reservations] = await Promise.all([
    prisma.amenityBlock.findMany({
      where: { amenityId: amenity.id, startDate: { lt: dayEnd }, endDate: { gt: dayStart } },
      orderBy: { startDate: 'asc' },
    }),
    prisma.reservation.findMany({
      where: {
        amenityId: amenity.id,
        status: { in: ACTIVE_RESERVATION_STATUSES },
        startTime: { lt: dayEnd },
        endTime: { gt: dayStart },
      },
      include: {
        resident: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startTime: 'asc' },
    }),
  ]);

  const open = minutesOfDay(amenity.openingTime);
  const close = minutesOfDay(amenity.closingTime);
  const now = new Date();
  const slots: AvailabilitySlot[] = [];

  if (isReservationDay(amenity, dayStart) && amenity.status === 'AVAILABLE' && close > open) {
    for (let minute = open; minute + duration <= close; minute += SLOT_STEP_MINUTES) {
      const slotStart = new Date(dayStart);
      slotStart.setHours(0, minute, 0, 0);
      const slotEnd = new Date(slotStart.getTime() + duration * 60000);

      let reason: string | undefined;
      if (slotStart <= now) reason = 'Past';
      else {
        const conflict = reservations.find(
          (row) => row.startTime < slotEnd && row.endTime > slotStart,
        );
        if (conflict) reason = 'Booked';
        else {
          const block = blocks.find(
            (row) => row.startDate < slotEnd && row.endDate > slotStart,
          );
          if (block) reason = 'Blocked';
        }
      }

      slots.push({
        start: timeString(slotStart),
        end: timeString(slotEnd),
        available: !reason,
        ...(reason ? { reason } : {}),
      });
    }
  }

  let reason: string | undefined;
  if (amenity.status !== 'AVAILABLE') reason = `${amenity.name} is currently unavailable.`;
  else if (!isReservationDay(amenity, dayStart)) reason = `${amenity.name} is closed on ${dayCode(dayStart)}.`;
  else if (slots.length === 0) reason = 'No bookable slots for this date.';

  return {
    amenity,
    date,
    duration,
    available: slots.some((slot) => slot.available),
    ...(reason ? { reason } : {}),
    slots,
    busy: reservations.map((row) => ({
      id: row.id,
      reference: row.reference,
      start: timeString(row.startTime),
      end: timeString(row.endTime),
      status: row.status,
      homeowner: `${row.resident.firstName} ${row.resident.lastName}`.trim(),
    })),
    blocked: blocks.map((row) => ({
      id: row.id,
      start: row.startDate.toISOString(),
      end: row.endDate.toISOString(),
      reason: row.reason,
    })),
  };
}

type ReservationWithRelations = Reservation & {
  amenity?: { name: string } | null;
  resident?: { firstName: string; lastName: string; homeownerCode: string | null } | null;
  property?: { block: string | null; lot: string | null; code: string } | null;
  approvedBy?: { firstName: string; lastName: string } | null;
  logs?: Array<{
    action: string;
    previousStatus: string | null;
    newStatus: string | null;
    remarks: string | null;
    createdAt: Date;
    performedBy?: { firstName: string; lastName: string } | null;
  }>;
};

/** Consistent API shape for reservation rows. */
export function serializeReservation(row: ReservationWithRelations) {
  return {
    id: row.id,
    reference: row.reference,
    amenity: row.amenity ? { id: row.amenityId, name: row.amenity.name } : { id: row.amenityId },
    homeowner: row.resident
      ? {
          id: row.residentId,
          name: `${row.resident.firstName} ${row.resident.lastName}`.trim(),
          homeownerCode: row.resident.homeownerCode,
        }
      : null,
    property: row.property,
    reservationDate: dateString(row.startTime),
    startTime: row.startTime,
    endTime: row.endTime,
    purpose: row.purpose,
    guestCount: row.guestCount,
    specialRequests: row.specialRequests,
    attachmentName: row.attachmentName,
    status: row.status,
    rejectionReason: row.rejectionReason,
    cancellationReason: row.cancellationReason,
    approvedBy: row.approvedBy
      ? `${row.approvedBy.firstName} ${row.approvedBy.lastName}`.trim()
      : null,
    approvedAt: row.approvedAt,
    fee: row.fee,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    logs: row.logs?.map((log) => ({
      action: log.action,
      previousStatus: log.previousStatus,
      newStatus: log.newStatus,
      remarks: log.remarks,
      createdAt: log.createdAt,
      performedBy: log.performedBy
        ? `${log.performedBy.firstName} ${log.performedBy.lastName}`.trim()
        : null,
    })),
  };
}
