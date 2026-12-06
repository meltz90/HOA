import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

export const authenticate: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = jwt.verify(token, env.jwtSecret) as JwtPayload & { sub?: string };
    if (!payload.sub) {
      res.status(401).json({ message: 'Invalid token' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      res.status(401).json({ message: 'Invalid or inactive account' });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      role: {
        id: user.role.id,
        name: user.role.name,
        permissions: user.role.permissions,
      },
    };

    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

export function requirePermission(permission: string): RequestHandler {
  return (req, res, next) => {
    const permissions = req.user?.role.permissions ?? [];
    if (permissions.includes('*') || permissions.includes(permission)) {
      next();
      return;
    }
    res.status(403).json({ message: 'You do not have permission to perform this action' });
  };
}

export function hasAnyPermission(permissions: string[], required: string[]): boolean {
  if (permissions.includes('*')) return true;
  return required.some((permission) => permissions.includes(permission));
}
