import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Uploaded images live in `server/uploads` in both dev (`src/lib`) and the
 * compiled build (`dist/lib`), so relative references stay stable.
 */
export const UPLOADS_DIR = path.resolve(here, '../../uploads');

export function ensureUploadsDir(): string {
  mkdirSync(UPLOADS_DIR, { recursive: true });
  return UPLOADS_DIR;
}
