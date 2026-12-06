import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createActivationToken, createPlaceholderPassword } from '../lib/activation.js';
import { findPropertyOccupant } from '../lib/homeownerAssignments.js';
import { sendActivationEmail } from '../lib/mailer.js';
import { env } from '../config/env.js';

const router = Router();
router.use(authenticate);

interface ExistingHomeowner {
  residentId: string | null;
  homeownerCode: string | null;
  name: string;
  email: string | null;
  accountStatus: string;
  property: { id: string; code: string; block: string | null; lot: string | null; address: string } | null;
}

class RegistrationConflict extends Error {
  code: string;
  existing?: ExistingHomeowner;

  constructor(code: string, message: string, existing?: ExistingHomeowner) {
    super(message);
    this.code = code;
    this.existing = existing;
  }
}

class AssignmentError extends Error {
  status: number;
  code: string;
  existing?: unknown;

  constructor(status: number, code: string, message: string, existing?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.existing = existing;
  }
}

const registerSchema = z.object({
  firstName: z.string().trim().min(1),
  middleName: z.string().trim().optional().nullable(),
  lastName: z.string().trim().min(1),
  email: z.string().email(),
  contactNumber: z.string().trim().optional().nullable(),
  blockNumber: z.string().trim().min(1),
  lotNumber: z.string().trim().min(1),
  propertyAddress: z.string().trim().min(1),
  propertyType: z.string().trim().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  linkResidentId: z.string().optional(),
  sendInvite: z.boolean().optional(),
});

function buildActivationUrl(token: string): string {
  return `${env.webUrl.replace(/\/+$/, '')}/activate/${token}`;
}

function generateHomeownerCode(): string {
  return `HO-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

async function uniquePropertyCode(
  tx: Prisma.TransactionClient,
  block: string,
  lot: string,
): Promise<string> {
  const base = `${block}-${lot}`;
  const exists = await tx.property.findUnique({ where: { code: base } });
  return exists ? `${base}-${randomBytes(2).toString('hex').toUpperCase()}` : base;
}

function fullName(first: string, middle: string | null | undefined, last: string): string {
  return [first, middle, last].filter(Boolean).join(' ');
}

/**
 * Registers a homeowner and, in the same transaction, creates the linked user
 * account (role Homeowner, status PENDING_ACTIVATION).
 *
 * Duplicate email / block+lot combinations return HTTP 409 with `existing`
 * details so the UI can offer to link the existing record instead.
 */
router.post(
  '/register',
  requirePermission('residents.manage'),
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        message: 'Please complete the required homeowner details',
        issues: parsed.error.flatten(),
      });
    }

    const input = parsed.data;
    const email = input.email.toLowerCase().trim();
    const status = input.status ?? 'ACTIVE';
    const displayName = fullName(input.firstName, input.middleName, input.lastName);

    const homeownerRole = await prisma.role.findUnique({ where: { name: 'Homeowner' } });
    if (!homeownerRole) {
      return res.status(500).json({
        message: 'The Homeowner role is not configured. Run the database seed.',
      });
    }

    const activation = createActivationToken();
    const placeholderHash = await bcrypt.hash(createPlaceholderPassword(), 10);

    interface RegistrationResult {
      resident: {
        id: string;
        homeownerCode: string | null;
        firstName: string;
        middleName: string | null;
        lastName: string;
        email: string | null;
        phone: string | null;
        status: string;
        property: {
          id: string;
          code: string;
          block: string | null;
          lot: string | null;
          address: string;
        };
      };
      user: { id: string; email: string; status: string };
      linkedExisting: boolean;
    }

    let result: RegistrationResult;

    try {
      result = await prisma.$transaction(async (tx) => {
        let residentId: string;
        let linkedExisting = false;
        let userId: string | null = null;

        if (input.linkResidentId) {
          // Link (or re-invite) an existing homeowner record instead of creating one.
          linkedExisting = true;
          const resident = await tx.resident.findUnique({
            where: { id: input.linkResidentId },
            include: { user: true, property: true },
          });
          if (!resident) {
            throw new RegistrationConflict(
              'NOT_FOUND',
              'The selected homeowner record no longer exists.',
            );
          }

          if (
            resident.property.block !== input.blockNumber ||
            resident.property.lot !== input.lotNumber
          ) {
            const conflicting = await tx.property.findFirst({
              where: {
                block: input.blockNumber,
                lot: input.lotNumber,
                id: { not: resident.propertyId },
              },
            });
            if (conflicting) {
              throw new RegistrationConflict(
                'DUPLICATE_PROPERTY',
                `Block ${input.blockNumber} Lot ${input.lotNumber} is already assigned to another property.`,
                {
                  residentId: resident.id,
                  homeownerCode: resident.homeownerCode,
                  name: fullName(resident.firstName, resident.middleName, resident.lastName),
                  email: resident.email,
                  accountStatus: resident.user?.status ?? 'NO_ACCOUNT',
                  property: conflicting,
                },
              );
            }
            await tx.property.update({
              where: { id: resident.propertyId },
              data: {
                block: input.blockNumber,
                lot: input.lotNumber,
                address: input.propertyAddress,
                ...(input.propertyType ? { type: input.propertyType } : {}),
              },
            });
          } else if (resident.property.address !== input.propertyAddress) {
            await tx.property.update({
              where: { id: resident.propertyId },
              data: { address: input.propertyAddress },
            });
          }

          await tx.resident.update({
            where: { id: resident.id },
            data: {
              homeownerCode: resident.homeownerCode ?? generateHomeownerCode(),
              firstName: input.firstName,
              middleName: input.middleName ?? null,
              lastName: input.lastName,
              phone: input.contactNumber ?? null,
              status,
            },
          });
          await tx.homeownerProperty.upsert({
            where: {
              residentId_propertyId: {
                residentId: resident.id,
                propertyId: resident.propertyId,
              },
            },
            update: { assignmentStatus: 'ACTIVE' },
            create: { residentId: resident.id, propertyId: resident.propertyId },
          });
          residentId = resident.id;
          userId = resident.user?.id ?? null;

          if (userId) {
            const account = resident.user!;
            if (account.status === 'ACTIVE') {
              throw new RegistrationConflict(
                'ACCOUNT_EXISTS',
                'This homeowner already has an active login account.',
                {
                  residentId: resident.id,
                  homeownerCode: resident.homeownerCode,
                  name: fullName(resident.firstName, resident.middleName, resident.lastName),
                  email: account.email,
                  accountStatus: account.status,
                  property: resident.property,
                },
              );
            }
            const emailOwner = await tx.user.findUnique({ where: { email } });
            if (emailOwner && emailOwner.id !== userId) {
              throw new RegistrationConflict(
                'DUPLICATE_EMAIL',
                'Another user account already uses this email address.',
                {
                  residentId: resident.id,
                  homeownerCode: resident.homeownerCode,
                  name: fullName(resident.firstName, resident.middleName, resident.lastName),
                  email,
                  accountStatus: emailOwner.status,
                  property: resident.property,
                },
              );
            }
            await tx.user.update({
              where: { id: userId },
              data: {
                email,
                firstName: input.firstName,
                lastName: input.lastName,
                phone: input.contactNumber ?? null,
                status: 'PENDING_ACTIVATION',
                activationToken: activation.hash,
                activationExpiresAt: activation.expiresAt,
              },
            });
          }
        } else {
          const existingUser = await tx.user.findUnique({
            where: { email },
            include: { resident: { include: { property: true } } },
          });
          if (existingUser) {
            throw new RegistrationConflict(
              'DUPLICATE_EMAIL',
              'A user account with this email address already exists.',
              {
                residentId: existingUser.resident?.id ?? null,
                homeownerCode: existingUser.resident?.homeownerCode ?? null,
                name: fullName(
                  existingUser.firstName,
                  existingUser.resident?.middleName,
                  existingUser.lastName,
                ),
                email: existingUser.email,
                accountStatus: existingUser.status,
                property: existingUser.resident?.property ?? null,
              },
            );
          }

          const existingResident = await tx.resident.findFirst({
            where: { email },
            include: { property: true, user: true },
          });
          if (existingResident) {
            throw new RegistrationConflict(
              'DUPLICATE_EMAIL',
              'A homeowner with this email address is already registered.',
              {
                residentId: existingResident.id,
                homeownerCode: existingResident.homeownerCode,
                name: fullName(
                  existingResident.firstName,
                  existingResident.middleName,
                  existingResident.lastName,
                ),
                email: existingResident.email,
                accountStatus: existingResident.user?.status ?? 'NO_ACCOUNT',
                property: existingResident.property,
              },
            );
          }

          let property = await tx.property.findUnique({
            where: { block_lot: { block: input.blockNumber, lot: input.lotNumber } },
          });
          if (property) {
            const occupant = await findPropertyOccupant(tx, property.id);
            if (occupant) {
              throw new RegistrationConflict(
                'DUPLICATE_PROPERTY',
                `Block ${input.blockNumber} Lot ${input.lotNumber} is already registered to ${fullName(occupant.firstName, occupant.middleName, occupant.lastName)}.`,
                {
                  residentId: occupant.id,
                  homeownerCode: occupant.homeownerCode,
                  name: fullName(occupant.firstName, occupant.middleName, occupant.lastName),
                  email: occupant.email,
                  accountStatus: occupant.user?.status ?? 'NO_ACCOUNT',
                  property,
                },
              );
            }
            property = await tx.property.update({
              where: { id: property.id },
              data: {
                address: input.propertyAddress,
                ...(input.propertyType ? { type: input.propertyType } : {}),
              },
            });
          } else {
            property = await tx.property.create({
              data: {
                code: await uniquePropertyCode(tx, input.blockNumber, input.lotNumber),
                block: input.blockNumber,
                lot: input.lotNumber,
                address: input.propertyAddress,
                type: input.propertyType || 'HOUSE',
              },
            });
          }

          const resident = await tx.resident.create({
            data: {
              homeownerCode: generateHomeownerCode(),
              firstName: input.firstName,
              middleName: input.middleName ?? null,
              lastName: input.lastName,
              email,
              phone: input.contactNumber ?? null,
              type: 'OWNER',
              status,
              propertyId: property.id,
            },
          });
          await tx.homeownerProperty.create({
            data: { residentId: resident.id, propertyId: property.id },
          });
          residentId = resident.id;
        }

        if (!userId) {
          const user = await tx.user.create({
            data: {
              email,
              passwordHash: placeholderHash,
              firstName: input.firstName,
              lastName: input.lastName,
              phone: input.contactNumber ?? null,
              status: 'PENDING_ACTIVATION',
              roleId: homeownerRole.id,
              activationToken: activation.hash,
              activationExpiresAt: activation.expiresAt,
            },
            select: { id: true, email: true, status: true },
          });
          userId = user.id;
          await tx.resident.update({ where: { id: residentId }, data: { userId: user.id } });
        }

        const resident = await tx.resident.findUnique({
          where: { id: residentId },
          include: { property: true, user: { select: { id: true, email: true, status: true } } },
        });
        if (!resident || !resident.user) {
          throw new Error('Failed to finalize the homeowner registration');
        }

        return {
          resident,
          user: resident.user,
          linkedExisting,
        };
      });
    } catch (error) {
      if (error instanceof RegistrationConflict) {
        return res.status(409).json({
          message: error.message,
          code: error.code,
          existing: error.existing ?? null,
        });
      }
      throw error;
    }

    const inviteUrl = buildActivationUrl(activation.token);
    let emailResult: { sent: boolean; reason?: string } = {
      sent: false,
      reason: 'Invitation email was disabled for this registration.',
    };
    if (input.sendInvite !== false) {
      emailResult = await sendActivationEmail({
        to: email,
        name: displayName,
        activationUrl: inviteUrl,
        propertyLabel: `${result.resident.property.code} — ${result.resident.property.address}`,
      });
    }

    return res.status(201).json({
      message: 'Homeowner and user account created successfully.',
      homeowner: {
        id: result.resident.id,
        homeownerCode: result.resident.homeownerCode,
        firstName: result.resident.firstName,
        middleName: result.resident.middleName,
        lastName: result.resident.lastName,
        email: result.resident.email,
        contactNumber: result.resident.phone,
        status: result.resident.status,
      },
      account: {
        id: result.user.id,
        email: result.user.email,
        status: result.user.status,
        role: 'Homeowner',
      },
      property: {
        id: result.resident.property.id,
        code: result.resident.property.code,
        block: result.resident.property.block,
        lot: result.resident.property.lot,
        address: result.resident.property.address,
      },
      activation: {
        url: inviteUrl,
        expiresAt: activation.expiresAt,
        emailSent: emailResult.sent,
        emailError: emailResult.reason ?? null,
      },
      linkedExisting: result.linkedExisting,
    });
  }),
);

/** Regenerate the activation token and resend the invitation email. */
router.post(
  '/:residentId/resend-activation',
  requirePermission('residents.manage'),
  asyncHandler(async (req, res) => {
    const resident = await prisma.resident.findUnique({
      where: { id: req.params.residentId },
      include: { user: true, property: true },
    });
    if (!resident) return res.status(404).json({ message: 'Homeowner not found' });
    if (!resident.user) {
      return res.status(400).json({ message: 'This homeowner has no linked user account.' });
    }
    if (resident.user.status === 'ACTIVE') {
      return res.status(400).json({ message: 'This account is already activated.' });
    }

    const activation = createActivationToken();
    await prisma.user.update({
      where: { id: resident.user.id },
      data: {
        status: 'PENDING_ACTIVATION',
        activationToken: activation.hash,
        activationExpiresAt: activation.expiresAt,
      },
    });

    const inviteUrl = buildActivationUrl(activation.token);
    const emailResult = await sendActivationEmail({
      to: resident.user.email,
      name: fullName(resident.firstName, resident.middleName, resident.lastName),
      activationUrl: inviteUrl,
      propertyLabel: `${resident.property.code} — ${resident.property.address}`,
    });

    return res.json({
      message: 'Activation invitation regenerated.',
      activation: {
        url: inviteUrl,
        expiresAt: activation.expiresAt,
        emailSent: emailResult.sent,
        emailError: emailResult.reason ?? null,
      },
    });
  }),
);

/** List a homeowner's property assignments (including inactive history). */
router.get(
  '/:residentId/properties',
  requirePermission('residents.view'),
  asyncHandler(async (req, res) => {
    const resident = await prisma.resident.findUnique({
      where: { id: req.params.residentId },
      select: { id: true, propertyId: true },
    });
    if (!resident) return res.status(404).json({ message: 'Homeowner not found' });

    const items = await prisma.homeownerProperty.findMany({
      where: { residentId: resident.id },
      include: { property: true },
      orderBy: [{ assignmentStatus: 'asc' }, { assignedDate: 'asc' }],
    });
    return res.json({ items, primaryPropertyId: resident.propertyId });
  }),
);

const assignSchema = z.object({
  propertyIds: z.array(z.string().min(1)).min(1),
});

/** Assign one or more additional properties to a homeowner. */
router.post(
  '/:residentId/properties',
  requirePermission('residents.manage'),
  asyncHandler(async (req, res) => {
    const parsed = assignSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: 'Select at least one property to assign.' });
    }
    const propertyIds = [...new Set(parsed.data.propertyIds)];

    const resident = await prisma.resident.findUnique({ where: { id: req.params.residentId } });
    if (!resident) return res.status(404).json({ message: 'Homeowner not found' });

    try {
      const items = await prisma.$transaction(async (tx) => {
        const properties = await tx.property.findMany({ where: { id: { in: propertyIds } } });
        if (properties.length !== propertyIds.length) {
          throw new AssignmentError(
            404,
            'PROPERTY_NOT_FOUND',
            'One or more selected properties no longer exist.',
          );
        }

        for (const property of properties) {
          const existing = await tx.homeownerProperty.findUnique({
            where: {
              residentId_propertyId: { residentId: resident.id, propertyId: property.id },
            },
          });
          if (existing?.assignmentStatus === 'ACTIVE') {
            throw new AssignmentError(
              409,
              'ALREADY_ASSIGNED',
              `${property.code} is already assigned to this homeowner.`,
            );
          }

          const occupant = await findPropertyOccupant(tx, property.id, resident.id);
          if (occupant) {
            throw new AssignmentError(
              409,
              'PROPERTY_OCCUPIED',
              `${property.code} is already occupied by ${fullName(occupant.firstName, occupant.middleName, occupant.lastName)}. Remove or transfer that assignment first.`,
              {
                residentId: occupant.id,
                name: fullName(occupant.firstName, occupant.middleName, occupant.lastName),
                email: occupant.email,
                property: {
                  id: property.id,
                  code: property.code,
                  block: property.block,
                  lot: property.lot,
                  address: property.address,
                },
              },
            );
          }

          if (existing) {
            await tx.homeownerProperty.update({
              where: { id: existing.id },
              data: { assignmentStatus: 'ACTIVE', assignedDate: new Date() },
            });
          } else {
            await tx.homeownerProperty.create({
              data: { residentId: resident.id, propertyId: property.id },
            });
          }
        }

        return tx.homeownerProperty.findMany({
          where: { residentId: resident.id },
          include: { property: true },
          orderBy: { assignedDate: 'asc' },
        });
      });

      return res.status(201).json({ message: 'Property assignment saved.', items });
    } catch (error) {
      if (error instanceof AssignmentError) {
        return res.status(error.status).json({
          message: error.message,
          code: error.code,
          existing: error.existing ?? null,
        });
      }
      throw error;
    }
  }),
);

/** Remove an assignment (kept as INACTIVE for history). */
router.delete(
  '/:residentId/properties/:assignmentId',
  requirePermission('residents.manage'),
  asyncHandler(async (req, res) => {
    const assignment = await prisma.homeownerProperty.findUnique({
      where: { id: req.params.assignmentId },
      include: { resident: true, property: true },
    });
    if (!assignment || assignment.residentId !== req.params.residentId) {
      return res.status(404).json({ message: 'Property assignment not found' });
    }
    if (assignment.assignmentStatus !== 'ACTIVE') return res.status(204).end();

    if (assignment.resident.propertyId === assignment.propertyId) {
      const other = await prisma.homeownerProperty.findFirst({
        where: {
          residentId: assignment.residentId,
          assignmentStatus: 'ACTIVE',
          id: { not: assignment.id },
        },
        orderBy: { assignedDate: 'asc' },
      });
      if (!other) {
        return res.status(400).json({
          message:
            'A homeowner must keep at least one property. Assign another property before removing this one.',
        });
      }
      await prisma.$transaction([
        prisma.homeownerProperty.update({
          where: { id: assignment.id },
          data: { assignmentStatus: 'INACTIVE' },
        }),
        prisma.resident.update({
          where: { id: assignment.residentId },
          data: { propertyId: other.propertyId },
        }),
      ]);
    } else {
      await prisma.homeownerProperty.update({
        where: { id: assignment.id },
        data: { assignmentStatus: 'INACTIVE' },
      });
    }

    return res.status(204).end();
  }),
);

/** Profile of the signed-in homeowner. */
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const resident = await prisma.resident.findUnique({
      where: { userId: req.user!.id },
      include: {
        property: true,
        homeownerProperties: {
          where: { assignmentStatus: 'ACTIVE' },
          include: { property: true },
          orderBy: { assignedDate: 'asc' },
        },
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            emailVerifiedAt: true,
            createdAt: true,
          },
        },
      },
    });
    if (!resident) {
      return res
        .status(404)
        .json({ message: 'No homeowner profile is linked to this account.' });
    }
    return res.json(resident);
  }),
);

/** Homeowner dashboard: profile plus property-scoped transactions. */
router.get(
  '/me/dashboard',
  asyncHandler(async (req, res) => {
    const resident = await prisma.resident.findUnique({
      where: { userId: req.user!.id },
      include: { property: true, user: { select: { email: true, status: true } } },
    });
    if (!resident) {
      return res
        .status(404)
        .json({ message: 'No homeowner profile is linked to this account.' });
    }

    let assignments = await prisma.homeownerProperty.findMany({
      where: { residentId: resident.id, assignmentStatus: 'ACTIVE' },
      include: { property: true },
      orderBy: { assignedDate: 'asc' },
    });
    if (assignments.length === 0) {
      // Legacy fallback: the primary property always belongs to the homeowner.
      const primary = await prisma.homeownerProperty.create({
        data: { residentId: resident.id, propertyId: resident.propertyId },
        include: { property: true },
      });
      assignments = [primary];
    }

    const requestedPropertyId =
      typeof req.query.propertyId === 'string' ? req.query.propertyId : '';
    const selected =
      assignments.find((row) => row.propertyId === requestedPropertyId) ??
      assignments.find((row) => row.propertyId === resident.propertyId) ??
      assignments[0];

    const propertyId = selected.propertyId;
    const now = new Date();

    const [
      invoices,
      payments,
      violations,
      workOrders,
      reservations,
      announcements,
      meetings,
      documents,
      invoiceTotals,
      paymentTotals,
      openViolations,
      openWorkOrders,
    ] = await Promise.all([
      prisma.invoice.findMany({
        where: { propertyId },
        orderBy: { dueDate: 'desc' },
        take: 25,
        include: {
          assessment: { select: { title: true, period: true } },
          payments: { orderBy: { paidAt: 'desc' } },
        },
      }),
      prisma.payment.findMany({
        where: { invoice: { propertyId } },
        orderBy: { paidAt: 'desc' },
        take: 15,
        include: { invoice: { select: { number: true } } },
      }),
      prisma.violation.findMany({
        where: { propertyId },
        orderBy: { issuedAt: 'desc' },
        take: 10,
      }),
      prisma.workOrder.findMany({
        where: { propertyId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.reservation.findMany({
        where: { residentId: resident.id },
        orderBy: { startTime: 'desc' },
        take: 10,
        include: { amenity: { select: { name: true } } },
      }),
      prisma.announcement.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      prisma.meeting.findMany({
        where: { scheduledAt: { gte: now }, status: 'SCHEDULED' },
        orderBy: { scheduledAt: 'asc' },
        take: 5,
      }),
      prisma.document.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { id: true, title: true, category: true, fileUrl: true },
      }),
      prisma.invoice.aggregate({ where: { propertyId }, _sum: { amount: true, balance: true } }),
      prisma.payment.aggregate({
        where: { invoice: { propertyId }, status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      prisma.violation.count({
        where: { propertyId, status: { in: ['OPEN', 'NOTICE_SENT'] } },
      }),
      prisma.workOrder.count({
        where: { propertyId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
      }),
    ]);

    return res.json({
      profile: {
        id: resident.id,
        homeownerCode: resident.homeownerCode,
        firstName: resident.firstName,
        middleName: resident.middleName,
        lastName: resident.lastName,
        email: resident.user?.email ?? resident.email,
        phone: resident.phone,
        status: resident.status,
        accountStatus: resident.user?.status ?? null,
        memberSince: resident.createdAt,
      },
      property: selected.property,
      properties: assignments.map((row) => row.property),
      primaryPropertyId: resident.propertyId,
      summary: {
        billed: invoiceTotals._sum.amount ?? 0,
        outstanding: invoiceTotals._sum.balance ?? 0,
        paid: paymentTotals._sum.amount ?? 0,
        openViolations,
        openWorkOrders,
      },
      invoices,
      payments,
      violations,
      workOrders,
      reservations,
      announcements,
      meetings,
      documents,
    });
  }),
);

export default router;
