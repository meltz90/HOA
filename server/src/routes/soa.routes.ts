import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get(
  '/:propertyId',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    const property = await prisma.property.findUnique({
      where: { id: req.params.propertyId },
      include: {
        residents: { orderBy: { lastName: 'asc' } },
        invoices: {
          orderBy: { dueDate: 'asc' },
          include: {
            assessment: true,
            payments: { orderBy: { paidAt: 'asc' } },
          },
        },
      },
    });

    if (!property) return res.status(404).json({ message: 'Property not found' });

    const totalBilled = property.invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
    const totalPaid = property.invoices.reduce(
      (sum, invoice) =>
        sum +
        invoice.payments
          .filter((payment) => payment.status === 'COMPLETED')
          .reduce((paid, payment) => paid + payment.amount, 0),
      0,
    );
    const balance = property.invoices.reduce((sum, invoice) => sum + invoice.balance, 0);

    const transactions = property.invoices
      .flatMap((invoice) =>
        invoice.payments.map((payment) => ({
          id: payment.id,
          date: payment.paidAt,
          reference: payment.orNumber ?? payment.reference ?? '—',
          description: `${invoice.assessment?.title ?? 'Invoice'} ${invoice.assessment?.period ?? ''}`.trim(),
          amount: payment.amount,
          method: payment.method,
          invoiceNumber: invoice.number,
        })),
      )
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const ledger = property.invoices.map((invoice) => ({
      id: invoice.id,
      number: invoice.number,
      date: invoice.dueDate,
      description: invoice.assessment?.title ?? 'Invoice',
      period: invoice.assessment?.period ?? null,
      amount: invoice.amount,
      balance: invoice.balance,
      status: invoice.status,
    }));

    return res.json({
      property: {
        id: property.id,
        code: property.code,
        address: property.address,
        block: property.block,
        lot: property.lot,
      },
      residents: property.residents,
      ledger,
      transactions,
      totals: { totalBilled, totalPaid, balance },
    });
  }),
);

export default router;
