import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashActivationToken } from '../lib/activation.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function toPublicUser(user: {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  status: string;
  role: { id: string; name: string; permissions: string[] };
}) {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    status: user.status,
    role: {
      id: user.role.id,
      name: user.role.name,
      permissions: user.role.permissions,
    },
  };
}

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: 'Enter a valid email and password' });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    if (user.status === 'PENDING_ACTIVATION') {
      return res.status(403).json({
        message:
          'Your account is pending activation. Open the activation link sent to your email to set your password.',
      });
    }
    if (user.status !== 'ACTIVE') {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = jwt.sign({ sub: user.id }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
    });

    return res.json({ token, user: toPublicUser(user) });
  }),
);

router.get(
  '/activation/:token',
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { activationToken: hashActivationToken(req.params.token) },
      include: {
        resident: { include: { property: { select: { code: true, address: true } } } },
      },
    });

    if (!user) {
      return res
        .status(400)
        .json({ message: 'This activation link is invalid or has already been used.' });
    }
    if (!user.activationExpiresAt || user.activationExpiresAt < new Date()) {
      return res.status(400).json({
        message:
          'This activation link has expired. Contact your HOA administrator for a new invitation.',
      });
    }
    if (user.status === 'ACTIVE') {
      return res.status(400).json({ message: 'This account is already activated. You can sign in.' });
    }

    return res.json({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      property: user.resident?.property ?? null,
      expiresAt: user.activationExpiresAt,
    });
  }),
);

const activationSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

router.post(
  '/activate',
  asyncHandler(async (req, res) => {
    const parsed = activationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message ?? 'Enter a valid password',
      });
    }

    const user = await prisma.user.findUnique({
      where: { activationToken: hashActivationToken(parsed.data.token) },
    });
    if (!user) {
      return res
        .status(400)
        .json({ message: 'This activation link is invalid or has already been used.' });
    }
    if (!user.activationExpiresAt || user.activationExpiresAt < new Date()) {
      return res.status(400).json({
        message:
          'This activation link has expired. Contact your HOA administrator for a new invitation.',
      });
    }
    if (user.status === 'ACTIVE') {
      return res.status(400).json({ message: 'This account is already activated. You can sign in.' });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(parsed.data.password, 10),
        status: 'ACTIVE',
        activationToken: null,
        activationExpiresAt: null,
        emailVerifiedAt: new Date(),
      },
    });

    return res.json({
      message: 'Your account is activated. You can now sign in.',
      email: user.email,
    });
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { role: true },
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    return res.json(toPublicUser(user));
  }),
);

export default router;
