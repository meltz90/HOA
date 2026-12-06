import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Creates junction rows for legacy residents that only have the original
 * primary-property pointer. Idempotent; safe to call on every boot.
 */
export async function backfillHomeownerProperties(): Promise<number> {
  const residents = await prisma.resident.findMany({
    where: { homeownerProperties: { none: {} } },
    select: { id: true, propertyId: true },
  });
  if (residents.length === 0) return 0;

  const result = await prisma.homeownerProperty.createMany({
    data: residents.map((resident) => ({
      residentId: resident.id,
      propertyId: resident.propertyId,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

/**
 * Returns the homeowner currently occupying a property, looking at both the
 * junction assignments and the legacy primary-property pointer.
 */
export async function findPropertyOccupant(
  db: Db,
  propertyId: string,
  excludeResidentId?: string,
) {
  const assignment = await db.homeownerProperty.findFirst({
    where: {
      propertyId,
      assignmentStatus: 'ACTIVE',
      ...(excludeResidentId ? { residentId: { not: excludeResidentId } } : {}),
    },
    include: { resident: { include: { user: true } } },
    orderBy: { assignedDate: 'asc' },
  });
  if (assignment) return assignment.resident;

  return db.resident.findFirst({
    where: {
      propertyId,
      ...(excludeResidentId ? { id: { not: excludeResidentId } } : {}),
    },
    include: { user: true },
  });
}
