import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendBillingEmail } from '../lib/billingMailer.js';
import { readBillingSettings } from '../lib/billingScheduler.js';

const router = Router();
router.use(authenticate);

const money = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

/**
 * Record a payment against a billing statement.
 */
router.post(
  '/statements/:id/pay',
  requirePermission('billing.manage'),
  asyncHandler(async (req, res) => {
    const { amount, method, reference } = z.object({
      amount: z.number().positive(),
      method: z.string().min(1),
      reference: z.string().optional(),
    }).parse(req.body);

    const statement = await prisma.billingStatement.findUnique({
      where: { id: req.params.id },
      include: {
        property: true,
        resident: { include: { user: true } },
        period: true,
      },
    });

    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    const newBalance = Math.max(statement.outstandingBalance - amount, 0);
    const newStatus =
      newBalance <= 0 ? 'PAID' : 'PARTIALLY_PAID';

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.billingPayment.create({
        data: {
          statementId: statement.id,
          payerId: statement.residentId ?? null,
          propertyId: statement.propertyId,
          amount,
          method,
          referenceNumber: reference ?? `PAY-${Date.now()}`,
          status: 'VERIFIED',
          verifiedById: req.user!.id,
          verifiedAt: new Date(),
        },
      });

      await tx.billingStatement.update({
        where: { id: statement.id },
        data: {
          totalPaid: statement.totalPaid + amount,
          outstandingBalance: newBalance,
          status: newStatus,
        },
      });

      await tx.billingLineItem.create({
        data: {
          statementId: statement.id,
          description: `Payment via ${method}`,
          chargeType: 'PAYMENT',
          amount: -amount,
          referenceId: created.id,
        },
      });

      return created;
    });

    // Send payment confirmation notification (best effort)
    if (statement.resident?.user) {
      const settings = await readBillingSettings();
      const emailEnabled =
        settings.paymentConfirmationNotification !== 'false' &&
        settings.smtpEnabled === 'true' &&
        settings.smtpHost;

      if (emailEnabled && statement.resident.user.email) {
        await sendBillingEmail({
          to: statement.resident.user.email,
          name: `${statement.resident.firstName} ${statement.resident.lastName}`.trim(),
          referenceNumber: statement.referenceNumber,
          propertyLabel: `${statement.property.code} · Block ${statement.property.block ?? '—'} / Lot ${statement.property.lot ?? '—'}`,
          period: statement.period?.period ?? '',
          amount,
          dueDate: new Date(statement.dueDate).toLocaleDateString(),
          status: newStatus,
          type: 'PAYMENT_CONFIRMATION',
        }).catch(() => {});
      }

      await prisma.notification.create({
        data: {
          userId: statement.resident.user.id,
          homeownerId: statement.residentId,
          title: 'Payment Received',
          message: `We have received your payment of ${money.format(amount)} for ${statement.period?.period ?? 'this period'}.`,
          notificationType: 'ANNOUNCEMENT',
          isRead: false,
        },
      }).catch(() => {});
    }

    return res.status(201).json(payment);
  }),
);

/**
 * List all billing payments.
 */
router.get(
  '/payments',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '');

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { referenceNumber: { contains: q, mode: 'insensitive' } },
        { statement: { referenceNumber: { contains: q, mode: 'insensitive' } } },
      ];
    }
    if (status) where.status = status;

    const payments = await prisma.billingPayment.findMany({
      where,
      include: {
        statement: { select: { referenceNumber: true, propertyId: true, period: { select: { period: true } }, totalAmountDue: true, outstandingBalance: true } },
        payer: { select: { firstName: true, lastName: true } },
        property: { select: { code: true, block: true, lot: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({ items: payments, total: payments.length });
  }),
);

export default router;
