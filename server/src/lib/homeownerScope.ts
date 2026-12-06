import type { Request } from 'express';

/**
 * Row-level scoping helpers for homeowner accounts.
 *
 * Homeowners keep their existing role permissions, but every list/detail read
 * is narrowed to records that belong to any property assigned to their account
 * (junction table) or to their legacy primary property. Staff, board members
 * and administrators are unaffected.
 */

export function isHomeowner(req: Request): boolean {
  return req.user?.role.name === 'Homeowner';
}

function userId(req: Request): string {
  return req.user!.id;
}

/** Prisma filter for Property rows owned by the user. */
function ownedPropertyFilter(id: string): Record<string, unknown> {
  return {
    OR: [
      { residents: { some: { userId: id } } },
      { homeowners: { some: { resident: { userId: id }, assignmentStatus: 'ACTIVE' } } },
    ],
  };
}

/** Resident row that belongs to the signed-in homeowner. */
export function ownResidentWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req) ? { userId: userId(req) } : null;
}

/** Filter for models that are Property themselves. */
export function ownPropertyWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req) ? ownedPropertyFilter(userId(req)) : null;
}

/** Filter for models with a `property` relation (violations, work orders…). */
export function ownPropertyRecordWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req) ? { property: ownedPropertyFilter(userId(req)) } : null;
}

/** Invoice rows for any of the homeowner's properties. */
export function ownInvoiceWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req) ? { property: ownedPropertyFilter(userId(req)) } : null;
}

/** Payment rows for invoices on any of the homeowner's properties. */
export function ownPaymentWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req)
    ? { invoice: { property: ownedPropertyFilter(userId(req)) } }
    : null;
}

/** Reservation rows created by the homeowner. */
export function ownReservationWhere(req: Request): Record<string, unknown> | null {
  return isHomeowner(req) ? { resident: { userId: userId(req) } } : null;
}
