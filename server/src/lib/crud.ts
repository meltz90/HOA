import { Router, type Request } from 'express';
import { prisma } from './prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

type Query = Record<string, string | undefined>;

export interface CrudConfig {
  /** Prisma model key, e.g. "property". */
  model: string;
  /** Permission used for reads, e.g. "properties.view". */
  readPermission: string;
  /** Permission used for writes. Defaults to readPermission with ".view" -> ".manage". */
  writePermission?: string;
  searchFields?: string[];
  filterFields?: string[];
  allowedFields: string[];
  include?: Record<string, unknown>;
  orderBy?: Record<string, unknown>;
  /** Extra where-clause applied to reads (and guarded writes) for this request. */
  scopeWhere?: (req: Request) => Record<string, unknown> | null;
  transformCreate?: (data: Record<string, unknown>, req: Request) => Record<string, unknown>;
  transformUpdate?: (data: Record<string, unknown>, req: Request) => Record<string, unknown>;
  afterCreate?: (record: Record<string, unknown>, req: Request) => Promise<void>;
  afterUpdate?: (record: Record<string, unknown>, req: Request) => Promise<void>;
  afterDelete?: (record: Record<string, unknown>, req: Request) => Promise<void>;
}

function pick(data: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const field of fields) {
    if (data[field] !== undefined) {
      output[field] = data[field];
    }
  }
  return output;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/**
 * HTML date/datetime-local inputs submit values like "2026-12-31" or
 * "2026-12-31T14:30", which Prisma rejects as not being full ISO-8601.
 * Convert them into Date objects before they reach the database.
 */
function normalizeDates(data: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (typeof value === 'string' && DATE_ONLY.test(value)) {
      output[key] = new Date(`${value}T00:00:00.000Z`);
    } else if (typeof value === 'string' && DATE_TIME.test(value)) {
      output[key] = new Date(`${value}Z`);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export function createCrudRouter(config: CrudConfig): Router {
  const router = Router();
  const delegate = () => (prisma as unknown as Record<string, any>)[config.model];
  const writePermission =
    config.writePermission ?? config.readPermission.replace(/\.view$/, '.manage');

  router.use(authenticate);

  router.get(
    '/',
    requirePermission(config.readPermission),
    asyncHandler(async (req, res) => {
      const query = req.query as Query;
      const { q, page: rawPage = '1', pageSize: rawPageSize = '100' } = query;
      const where: Record<string, unknown> = {};

      if (config.searchFields?.length && q) {
        where.OR = config.searchFields.map((field) => ({
          [field]: { contains: q, mode: 'insensitive' },
        }));
      }

      for (const field of config.filterFields ?? []) {
        if (query[field]) where[field] = query[field];
      }

      const scope = config.scopeWhere?.(req) ?? null;
      const scopedWhere = scope ? { AND: [where, scope] } : where;

      const page = Math.max(Number(rawPage) || 1, 1);
      const pageSize = Math.min(Math.max(Number(rawPageSize) || 100, 1), 500);

      const [items, total] = await Promise.all([
        delegate().findMany({
          where: scopedWhere,
          include: config.include,
          orderBy: config.orderBy ?? { createdAt: 'desc' },
          take: pageSize,
          skip: (page - 1) * pageSize,
        }),
        delegate().count({ where: scopedWhere }),
      ]);

      res.json({ items, total, page, pageSize });
    }),
  );

  router.get(
    '/:id',
    requirePermission(config.readPermission),
    asyncHandler(async (req, res) => {
      const scope = config.scopeWhere?.(req) ?? null;
      const item = scope
        ? await delegate().findFirst({
            where: { AND: [{ id: req.params.id }, scope] },
            include: config.include,
          })
        : await delegate().findUnique({
            where: { id: req.params.id },
            include: config.include,
          });
      if (!item) return res.status(404).json({ message: 'Not found' });
      return res.json(item);
    }),
  );

  router.post(
    '/',
    requirePermission(writePermission),
    asyncHandler(async (req, res) => {
      let data = pick(req.body ?? {}, config.allowedFields);
      if (config.transformCreate) data = config.transformCreate(data, req);
      data = normalizeDates(data);
      const created = await delegate().create({ data, include: config.include });
      if (config.afterCreate) await config.afterCreate(created, req);
      res.status(201).json(created);
    }),
  );

  router.patch(
    '/:id',
    requirePermission(writePermission),
    asyncHandler(async (req, res) => {
      const scope = config.scopeWhere?.(req) ?? null;
      if (scope) {
        const existing = await delegate().findFirst({
          where: { AND: [{ id: req.params.id }, scope] },
        });
        if (!existing) return res.status(404).json({ message: 'Not found' });
      }
      let data = pick(req.body ?? {}, config.allowedFields);
      if (config.transformUpdate) data = config.transformUpdate(data, req);
      data = normalizeDates(data);
      const updated = await delegate().update({
        where: { id: req.params.id },
        data,
        include: config.include,
      });
      if (config.afterUpdate) await config.afterUpdate(updated, req);
      res.json(updated);
    }),
  );

  router.delete(
    '/:id',
    requirePermission(writePermission),
    asyncHandler(async (req, res) => {
      const scope = config.scopeWhere?.(req) ?? null;
      if (scope) {
        const existing = await delegate().findFirst({
          where: { AND: [{ id: req.params.id }, scope] },
        });
        if (!existing) return res.status(404).json({ message: 'Not found' });
      }
      const deleted = await delegate().delete({ where: { id: req.params.id } });
      if (config.afterDelete) await config.afterDelete(deleted, req);
      res.status(204).end();
    }),
  );

  return router;
}
