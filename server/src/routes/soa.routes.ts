import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isHomeowner } from '../lib/homeownerScope.js';

const router = Router();
router.use(authenticate);

router.get(
  '/:propertyId',
  requirePermission('billing.view'),
  asyncHandler(async (req, res) => {
    if (isHomeowner(req)) {
      const [assigned, primary] = await Promise.all([
        prisma.homeownerProperty.findFirst({
          where: {
            propertyId: req.params.propertyId,
            assignmentStatus: 'ACTIVE',
            resident: { userId: req.user!.id },
          },
          select: { id: true },
        }),
        prisma.resident.findFirst({
          where: { userId: req.user!.id, propertyId: req.params.propertyId },
          select: { id: true },
        }),
      ]);
      if (!assigned && !primary) {
        return res
          .status(403)
          .json({ message: 'You can only view the statement for your own property.' });
      }
    }

    const property = await prisma.property.findUnique({
      where: { id: req.params.propertyId },
      include: {
        residents: { orderBy: { lastName: 'asc' } },
        homeowners: {
          where: { assignmentStatus: 'ACTIVE' },
          include: { resident: true },
        },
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

    const assignedResidents = new Map<string, (typeof property.residents)[number]>();
    for (const row of property.residents) assignedResidents.set(row.id, row);
    for (const assignment of property.homeowners) {
      assignedResidents.set(assignment.resident.id, assignment.resident);
    }
    const residents = [...assignedResidents.values()].sort((a, b) =>
      a.lastName.localeCompare(b.lastName),
    );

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
      residents,
      ledger,
      transactions,
      totals: { totalBilled, totalPaid, balance },
    });
  }),
);

export default router;
