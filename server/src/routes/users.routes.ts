import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

const publicSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  status: true,
  roleId: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { id: true, name: true, permissions: true } },
} as const;

const createSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional().nullable(),
  status: z.string().optional(),
  roleId: z.string().min(1),
});

const updateSchema = createSchema.partial();

router.get(
  '/',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const where = q
      ? {
          OR: [
            { firstName: { contains: q, mode: 'insensitive' as const } },
            { lastName: { contains: q, mode: 'insensitive' as const } },
            { email: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const items = await prisma.user.findMany({
      where,
      select: publicSelect,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ items, total: items.length, page: 1, pageSize: items.length });
  }),
);

router.get(
  '/:id',
  requirePermission('users.view'),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: publicSelect,
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json(user);
  }),
);

router.post(
  '/',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid user data', issues: parsed.error.flatten() });
    }
    const { password, ...rest } = parsed.data;
    if (!password) {
      return res.status(400).json({ message: 'Password is required when creating a user' });
    }

    const user = await prisma.user.create({
      data: {
        ...rest,
        email: rest.email.toLowerCase().trim(),
        passwordHash: await bcrypt.hash(password, 10),
        status: rest.status ?? 'ACTIVE',
      },
      select: publicSelect,
    });

    res.status(201).json(user);
  }),
);

router.patch(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Invalid user data', issues: parsed.error.flatten() });
    }

    const { password, ...rest } = parsed.data;
    const data: Record<string, unknown> = { ...rest };
    if (rest.email) data.email = rest.email.toLowerCase().trim();
    if (password) data.passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: publicSelect,
    });

    res.json(user);
  }),
);

router.delete(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user!.id) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }
    await prisma.user.delete({ where: { id: req.params.id } });
    res.status(204).end();
  }),
);

export default router;
