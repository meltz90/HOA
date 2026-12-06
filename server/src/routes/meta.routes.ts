import { Router } from 'express';
import { PERMISSIONS } from '../lib/permissions.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get(
  '/permissions',
  authenticate,
  asyncHandler(async (_req, res) => {
    res.json({ permissions: PERMISSIONS });
  }),
);

export default router;
