import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Private storage for reservation supporting documents. */
export const RESERVATIONS_DIR = path.resolve(here, '../../storage/reservations');

export function ensureReservationsDir(): string {
  mkdirSync(RESERVATIONS_DIR, { recursive: true });
  return RESERVATIONS_DIR;
}
