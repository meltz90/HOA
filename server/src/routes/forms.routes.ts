import { Router, type Request } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { DownloadableForm } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  ensureFormsDir,
  FORMS_DIR,
  humanFileType,
  isAllowedFormFile,
  isPreviewable,
} from '../lib/formStorage.js';

const router = Router();
router.use(authenticate);
ensureFormsDir();

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const VALID_STATUS = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const VALID_VISIBILITY = ['ALL', 'HOMEOWNERS'];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, FORMS_DIR),
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, `form-${Date.now()}-${randomUUID().slice(0, 8)}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (isAllowedFormFile(file.originalname, file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(
      new Error(
        'Unsupported file type. Allowed: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG',
      ),
    );
  },
});

function uploadSingle(req: Request, res: any, next: any) {
  upload.single('file')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ message: 'File is too large (maximum 10 MB)' });
      return;
    }
    res.status(400).json({
      message: error instanceof Error ? error.message : 'Unable to upload file',
    });
  });
}

function canManage(req: Request): boolean {
  const permissions = req.user?.role.permissions ?? [];
  return permissions.includes('*') || permissions.includes('documents.manage');
}

function canAccessForm(req: Request, form: DownloadableForm): boolean {
  if (canManage(req)) return true;
  if (form.status !== 'PUBLISHED') return false;
  if (form.visibility === 'HOMEOWNERS' && req.user?.role.name !== 'Homeowner') return false;
  return true;
}

type FormWithUploader = DownloadableForm & {
  uploadedBy?: { id: string; firstName: string; lastName: string } | null;
};

function publicForm(form: FormWithUploader) {
  return {
    id: form.id,
    formName: form.formName,
    description: form.description,
    category: form.category,
    originalFilename: form.originalFilename,
    fileType: form.fileType,
    fileSize: form.fileSize,
    visibility: form.visibility,
    status: form.status,
    uploadedBy: form.uploadedBy
      ? {
          id: form.uploadedBy.id,
          name: `${form.uploadedBy.firstName} ${form.uploadedBy.lastName}`.trim(),
        }
      : null,
    publishedAt: form.publishedAt,
    createdAt: form.createdAt,
    updatedAt: form.updatedAt,
    downloadUrl: `/forms/${form.id}/download`,
    previewUrl: isPreviewable(form.originalFilename)
      ? `/forms/${form.id}/preview`
      : null,
  };
}

const uploaderSelect = { id: true, firstName: true, lastName: true } as const;

async function logAction(
  actorId: string | undefined,
  formId: string | null,
  formName: string,
  action: string,
  details?: string,
) {
  await prisma.formAuditLog.create({
    data: { actorId, formId, formName, action, details },
  });
}

async function discardFile(file: Express.Multer.File | undefined) {
  if (!file) return;
  await unlink(file.path).catch(() => {});
}

/** List forms. Homeowners only ever receive published, visible forms. */
router.get(
  '/',
  requirePermission('documents.view'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const category = String(req.query.category ?? '').trim();
    const status = String(req.query.status ?? '').trim();

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { formName: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { originalFilename: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;

    if (canManage(req)) {
      if (status) where.status = status;
    } else {
      where.status = 'PUBLISHED';
      if (req.user?.role.name !== 'Homeowner') where.visibility = 'ALL';
    }

    const items = await prisma.downloadableForm.findMany({
      where,
      include: { uploadedBy: { select: uploaderSelect } },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ items: items.map(publicForm), total: items.length });
  }),
);

/** Recent administrative activity. */
router.get(
  '/audit',
  requirePermission('documents.manage'),
  asyncHandler(async (_req, res) => {
    const items = await prisma.formAuditLog.findMany({
      include: { actor: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return res.json({ items });
  }),
);

router.get(
  '/:id/download',
  requirePermission('documents.view'),
  asyncHandler(async (req, res) => {
    const form = await prisma.downloadableForm.findUnique({ where: { id: req.params.id } });
    if (!form || !canAccessForm(req, form)) {
      return res.status(404).json({ message: 'Form not found' });
    }
    return res.download(form.filePath, form.originalFilename, (error) => {
      if (error && !res.headersSent) {
        res.status(404).json({ message: 'File is no longer available' });
      }
    });
  }),
);

router.get(
  '/:id/preview',
  requirePermission('documents.view'),
  asyncHandler(async (req, res) => {
    const form = await prisma.downloadableForm.findUnique({ where: { id: req.params.id } });
    if (!form || !canAccessForm(req, form)) {
      return res.status(404).json({ message: 'Form not found' });
    }
    if (!isPreviewable(form.originalFilename)) {
      return res.status(415).json({ message: 'This file type cannot be previewed' });
    }
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${form.originalFilename.replace(/"/g, '')}"`,
    );
    return res.sendFile(form.filePath);
  }),
);

router.post(
  '/',
  requirePermission('documents.manage'),
  uploadSingle,
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ message: 'Select a file to upload' });

    const formName = String(req.body.formName ?? '').trim();
    if (!formName) {
      await discardFile(file);
      return res.status(400).json({ message: 'Form name is required' });
    }

    const status = VALID_STATUS.includes(req.body.status) ? req.body.status : 'DRAFT';
    const visibility = VALID_VISIBILITY.includes(req.body.visibility)
      ? req.body.visibility
      : 'ALL';
    const category = String(req.body.category ?? '').trim() || 'General Forms';
    const description = String(req.body.description ?? '').trim() || null;

    try {
      const form = await prisma.downloadableForm.create({
        data: {
          formName,
          description,
          category,
          originalFilename: file.originalname,
          storedFilename: file.filename,
          filePath: file.path,
          fileType: humanFileType(file.originalname),
          fileSize: file.size,
          visibility,
          status,
          uploadedById: req.user!.id,
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
        },
        include: { uploadedBy: { select: uploaderSelect } },
      });

      await logAction(req.user!.id, form.id, form.formName, 'UPLOADED', form.originalFilename);
      if (status === 'PUBLISHED') {
        await logAction(req.user!.id, form.id, form.formName, 'PUBLISHED');
      }
      return res.status(201).json(publicForm(form));
    } catch (error) {
      await discardFile(file);
      throw error;
    }
  }),
);

router.patch(
  '/:id',
  requirePermission('documents.manage'),
  uploadSingle,
  asyncHandler(async (req, res) => {
    const existing = await prisma.downloadableForm.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      await discardFile(req.file);
      return res.status(404).json({ message: 'Form not found' });
    }

    const data: Record<string, unknown> = {};
    if (req.body.formName !== undefined) {
      const formName = String(req.body.formName).trim();
      if (!formName) {
        await discardFile(req.file);
        return res.status(400).json({ message: 'Form name is required' });
      }
      data.formName = formName;
    }
    if (req.body.description !== undefined) {
      data.description = String(req.body.description).trim() || null;
    }
    if (req.body.category !== undefined) {
      data.category = String(req.body.category).trim() || 'General Forms';
    }
    if (req.body.visibility !== undefined) {
      if (!VALID_VISIBILITY.includes(req.body.visibility)) {
        await discardFile(req.file);
        return res.status(400).json({ message: 'Invalid visibility value' });
      }
      data.visibility = req.body.visibility;
    }

    let statusChange: string | null = null;
    if (req.body.status !== undefined) {
      if (!VALID_STATUS.includes(req.body.status)) {
        await discardFile(req.file);
        return res.status(400).json({ message: 'Invalid status value' });
      }
      if (req.body.status !== existing.status) {
        statusChange = req.body.status;
        data.status = req.body.status;
        data.publishedAt =
          req.body.status === 'PUBLISHED' ? existing.publishedAt ?? new Date() : existing.publishedAt;
      }
    }

    if (req.file) {
      data.originalFilename = req.file.originalname;
      data.storedFilename = req.file.filename;
      data.filePath = req.file.path;
      data.fileType = humanFileType(req.file.originalname);
      data.fileSize = req.file.size;
    }

    let updated;
    try {
      updated = await prisma.downloadableForm.update({
        where: { id: existing.id },
        data,
        include: { uploadedBy: { select: uploaderSelect } },
      });
    } catch (error) {
      await discardFile(req.file);
      throw error;
    }

    if (req.file) {
      await logAction(
        req.user!.id,
        updated.id,
        updated.formName,
        'FILE_REPLACED',
        `${existing.originalFilename} → ${updated.originalFilename}`,
      );
      await unlink(existing.filePath).catch(() => {});
    }
    if (statusChange === 'PUBLISHED') {
      await logAction(req.user!.id, updated.id, updated.formName, 'PUBLISHED');
    } else if (statusChange === 'ARCHIVED') {
      await logAction(req.user!.id, updated.id, updated.formName, 'ARCHIVED');
    } else if (statusChange === 'DRAFT') {
      await logAction(req.user!.id, updated.id, updated.formName, 'UNPUBLISHED');
    }
    if (!req.file && !statusChange) {
      await logAction(req.user!.id, updated.id, updated.formName, 'UPDATED');
    }

    return res.json(publicForm(updated));
  }),
);

router.delete(
  '/:id',
  requirePermission('documents.manage'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.downloadableForm.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) return res.status(404).json({ message: 'Form not found' });

    await prisma.downloadableForm.delete({ where: { id: existing.id } });
    await logAction(
      req.user!.id,
      existing.id,
      existing.formName,
      'DELETED',
      existing.originalFilename,
    );
    await unlink(existing.filePath).catch(() => {});
    return res.status(204).end();
  }),
);

export default router;
