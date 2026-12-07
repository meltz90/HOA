import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Downloadable form files are private application storage. They live outside
 * `server/uploads` so they are never exposed by the public static handler; all
 * access goes through authenticated download/preview endpoints.
 */
export const FORMS_DIR = path.resolve(here, '../../storage/forms');

export function ensureFormsDir(): string {
  mkdirSync(FORMS_DIR, { recursive: true });
  return FORMS_DIR;
}

/** Allowed extension → accepted MIME types. */
export const FORM_FILE_TYPES: Record<string, string[]> = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
};

export const FORM_FILE_EXTENSIONS = Object.keys(FORM_FILE_TYPES);

export function isAllowedFormFile(originalName: string, mimetype: string): boolean {
  const extension = path.extname(originalName).toLowerCase();
  const allowedMime = FORM_FILE_TYPES[extension];
  if (!allowedMime) return false;
  return allowedMime.includes(mimetype);
}

export function humanFileType(originalName: string): string {
  const extension = path.extname(originalName).toLowerCase().replace('.', '');
  return extension ? extension.toUpperCase() : 'FILE';
}

/** PDF and images can render inline in a browser preview. */
export function isPreviewable(originalName: string): boolean {
  const extension = path.extname(originalName).toLowerCase();
  return ['.pdf', '.jpg', '.jpeg', '.png'].includes(extension);
}
