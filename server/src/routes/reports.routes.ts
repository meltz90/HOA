import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

router.get(
  '/financial',
  requirePermission('reports.view'),
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [invoices, payments, expenses] = await Promise.all([
      prisma.invoice.findMany({
        select: { amount: true, balance: true, dueDate: true, status: true },
      }),
      prisma.payment.findMany({
        where: { paidAt: { gte: sixMonthsAgo }, status: 'COMPLETED' },
        select: { amount: true, paidAt: true },
      }),
      prisma.expense.findMany({
        where: { date: { gte: sixMonthsAgo } },
        select: { amount: true, date: true, category: true },
      }),
    ]);

    const totalBilled = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
    const totalOutstanding = invoices.reduce((sum, invoice) => sum + invoice.balance, 0);
    const totalCollected = payments.reduce((sum, payment) => sum + payment.amount, 0);
    const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);

    const monthly: Record<string, { collected: number; expenses: number }> = {};
    for (let i = 5; i >= 0; i -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthly[monthKey(date)] = { collected: 0, expenses: 0 };
    }
    for (const payment of payments) {
      const key = monthKey(payment.paidAt);
      if (monthly[key]) monthly[key].collected += payment.amount;
    }
    for (const expense of expenses) {
      const key = monthKey(expense.date);
      if (monthly[key]) monthly[key].expenses += expense.amount;
    }

    const expenseByCategory: Record<string, number> = {};
    for (const expense of expenses) {
      expenseByCategory[expense.category] = (expenseByCategory[expense.category] ?? 0) + expense.amount;
    }

    const overdue = invoices.filter((invoice) => invoice.balance > 0 && invoice.dueDate < now);

    res.json({
      totals: {
        totalBilled,
        totalOutstanding,
        totalCollected,
        totalExpenses,
        net: totalCollected - totalExpenses,
        overdueCount: overdue.length,
        overdueAmount: overdue.reduce((sum, invoice) => sum + invoice.balance, 0),
      },
      monthly: Object.entries(monthly).map(([month, values]) => ({ month, ...values })),
      expenseByCategory: Object.entries(expenseByCategory)
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount),
    });
  }),
);

export default router;
