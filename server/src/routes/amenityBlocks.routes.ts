import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router({ mergeParams: true });
router.use(authenticate);

const blockSchema = z.object({
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  reason: z.string().optional(),
});

function amenityId(req: { params: Record<string, string> }): string {
  return req.params.amenityId;
}

/** Maintenance / blocked date ranges for an amenity. */
router.get(
  '/',
  requirePermission('amenities.view'),
  asyncHandler(async (req, res) => {
    const items = await prisma.amenityBlock.findMany({
      where: { amenityId: amenityId(req as any) },
      orderBy: { startDate: 'asc' },
    });
    return res.json({ items });
  }),
);

router.post(
  '/',
  requirePermission('amenities.manage'),
  asyncHandler(async (req, res) => {
    const id = amenityId(req as any);
    const parsed = blockSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: 'Enter a start date, end date and reason' });
    }
    const start = new Date(`${parsed.data.startDate}T00:00:00`);
    const end = new Date(`${parsed.data.endDate}T23:59:59.999`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return res.status(400).json({ message: 'Enter a valid date range' });
    }

    const amenity = await prisma.amenity.findUnique({ where: { id } });
    if (!amenity) return res.status(404).json({ message: 'Amenity not found' });

    const item = await prisma.amenityBlock.create({
      data: {
        amenityId: id,
        startDate: start,
        endDate: end,
        reason: parsed.data.reason?.trim() || null,
      },
    });
    return res.status(201).json(item);
  }),
);

router.delete(
  '/:blockId',
  requirePermission('amenities.manage'),
  asyncHandler(async (req, res) => {
    const block = await prisma.amenityBlock.findUnique({ where: { id: req.params.blockId } });
    if (!block || block.amenityId !== amenityId(req as any)) {
      return res.status(404).json({ message: 'Blocked date not found' });
    }
    await prisma.amenityBlock.delete({ where: { id: block.id } });
    return res.status(204).end();
  }),
);

export default router;
