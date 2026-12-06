import type { NextFunction, Request, Response } from 'express';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: 'Route not found' });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const anyErr = err as {
    status?: number;
    statusCode?: number;
    message?: string;
    code?: string;
    meta?: { target?: string[] };
  };

  // Prisma known request errors
  if (anyErr.code === 'P2002') {
    const target = anyErr.meta?.target?.join(', ') ?? 'value';
    return res.status(409).json({ message: `A record with this ${target} already exists` });
  }
  if (anyErr.code === 'P2025') {
    return res.status(404).json({ message: 'Record not found' });
  }
  if (anyErr.code === 'P2003') {
    return res.status(400).json({ message: 'Related record does not exist or is still in use' });
  }

  const status = anyErr.status ?? anyErr.statusCode ?? 500;
  if (status >= 500) {
    console.error(err);
  }
  return res.status(status).json({ message: anyErr.message || 'Something went wrong' });
}
