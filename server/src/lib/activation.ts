import { createHash, randomBytes } from 'node:crypto';

const ACTIVATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ActivationToken {
  /** Raw token sent to the homeowner (never stored). */
  token: string;
  /** SHA-256 hash persisted on the user record. */
  hash: string;
  expiresAt: Date;
}

export function createActivationToken(): ActivationToken {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    hash: hashActivationToken(token),
    expiresAt: new Date(Date.now() + ACTIVATION_TTL_MS),
  };
}

export function hashActivationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Unusable random password placeholder until the homeowner activates. */
export function createPlaceholderPassword(): string {
  return randomBytes(24).toString('base64url');
}
