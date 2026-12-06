import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ownPaymentWhere } from '../lib/homeownerScope.js';

const router = Router();
router.use(authenticate);

const include = {
  invoice: {
    include: {
      property: { select: { id: true, code: true, address: true } },
    },
  },
} as const;

router.get(
  '/',
  requirePermission('payments.view'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const scope = ownPaymentWhere(req);
    const where = {
      ...(q
        ? {
            OR: [
              { reference: { contains: q, mode: 'insensitive' as const } },
              { invoice: { number: { contains: q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
      ...(scope ? { AND: [scope] } : {}),
    };
    const items = await prisma.payment.findMany({
      where,
      include,
      orderBy: { paidAt: 'desc' },
    });
    res.json({ items, total: items.length, page: 1, pageSize: items.length });
  }),
);

router.get(
  '/:id',
  requirePermission('payments.view'),
  asyncHandler(async (req, res) => {
    const scope = ownPaymentWhere(req);
    const item = scope
      ? await prisma.payment.findFirst({
          where: { AND: [{ id: req.params.id }, scope] },
          include,
        })
      : await prisma.payment.findUnique({ where: { id: req.params.id }, include });
    if (!item) return res.status(404).json({ message: 'Payment not found' });
    return res.json(item);
  }),
);

router.post(
  '/',
  requirePermission('payments.manage'),
  asyncHandler(async (req, res) => {
    const { invoiceId, amount, method, reference, paidAt, category, period, orNumber } =
      req.body ?? {};
    const numericAmount = Number(amount);

    if (!invoiceId || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Select an invoice and enter a valid amount' });
    }

    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          orNumber: orNumber || `OR-${Date.now()}`,
          invoiceId,
          amount: numericAmount,
          category: category || 'Monthly Dues',
          period: period || null,
          method: method || 'Cash / Check',
          reference: reference || null,
          paidAt: paidAt ? new Date(paidAt) : new Date(),
          status: 'COMPLETED',
        },
        include,
      });

      const balance = Math.max(invoice.balance - numericAmount, 0);
      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          balance,
          status: balance <= 0 ? 'PAID' : 'PARTIAL',
        },
      });

      return created;
    });

    res.status(201).json(payment);
  }),
);

router.delete(
  '/:id',
  requirePermission('payments.manage'),
  asyncHandler(async (req, res) => {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.id } });
    if (!payment) return res.status(404).json({ message: 'Payment not found' });

    await prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: payment.id } });
      const invoice = await tx.invoice.findUnique({ where: { id: payment.invoiceId } });
      if (invoice) {
        const balance = invoice.balance + payment.amount;
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { balance, status: balance >= invoice.amount ? 'UNPAID' : 'PARTIAL' },
        });
      }
    });

    res.status(204).end();
  }),
);

export default router;
