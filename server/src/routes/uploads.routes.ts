import { Router } from 'express';
import multer from 'multer';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { ensureUploadsDir, UPLOADS_DIR } from '../lib/uploads.js';

const router = Router();
ensureUploadsDir();

const ALLOWED_TYPES = new Map<string, string>([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const extension = ALLOWED_TYPES.get(file.mimetype) ?? '.img';
    const base = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${base}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.has(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error('Only PNG, JPG, WebP, or GIF images are allowed'));
  },
});

router.post(
  '/',
  authenticate,
  requirePermission('settings.manage'),
  (req, res, next) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ message: 'Image is too large (maximum 6 MB)' });
        return;
      }
      res.status(400).json({
        message: err instanceof Error ? err.message : 'Unable to upload image',
      });
    });
  },
  (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: 'No image was uploaded' });
      return;
    }
    res.status(201).json({
      url: `/api/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
    });
  },
);

export default router;
