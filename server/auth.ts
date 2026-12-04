import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import type { AdminModuleKey, HeaderMenuKey, UserRole } from '../src/types/hoa.js';
import { getDb } from './store.js';

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

let firebaseProjectIdCache: string | null = null;
function getFirebaseProjectId(): string | null {
  if (firebaseProjectIdCache) return firebaseProjectIdCache;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) {
        firebaseProjectIdCache = parsed.projectId;
        return firebaseProjectIdCache;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expiresAt > Date.now()) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase public verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  cachedCerts = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
  return certs;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token algorithm.');
  }

  const certs = await getGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Firebase token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  const validSig = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!validSig) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (!payload.sub || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject missing.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp invalid.');
  }
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Verified Google email address is required.');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
    name: payload.name,
  };
}

export interface SessionPayload {
  sub: string;
  role: UserRole;
  displayName: string;
  email?: string;
  adminUserId?: string;
  roleId?: string;
  homeownerId?: string;
  unitLabel?: string;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
  allowedModules?: AdminModuleKey[];
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function verifyEnvPasscode(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const fullPayload: SessionPayload = { ...payload, exp: expiresAt };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return { token: `${encoded}.${signature}`, expiresAt };
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export function resolveAdminPermissions(auth: SessionPayload): {
  active: boolean;
  roleName: string;
  allowedModules: AdminModuleKey[];
  allowedHeaderMenus: HeaderMenuKey[];
} {
  const db = getDb();
  if (auth.sub === 'env-admin') {
    const superRole = db.roles.find((r) => r.id === 'role-super-admin') ?? db.roles[0];
    return {
      active: true,
      roleName: superRole?.name || 'Super Administrator',
      allowedModules: superRole?.allowedModules || [],
      allowedHeaderMenus: superRole?.allowedHeaderMenus || [
        'admin_dashboard',
        'homeowner_portal',
        'service_tickets',
        'all_modules',
      ],
    };
  }

  const adminUser = db.adminUsers.find((u) => u.id === (auth.adminUserId || auth.sub));
  if (!adminUser || adminUser.status !== 'active') {
    return { active: false, roleName: 'Disabled', allowedModules: [], allowedHeaderMenus: [] };
  }

  const roleDef = db.roles.find((r) => r.id === adminUser.roleId);
  if (!roleDef) {
    return { active: false, roleName: 'Unassigned', allowedModules: [], allowedHeaderMenus: [] };
  }

  return {
    active: true,
    roleName: roleDef.name,
    allowedModules: roleDef.allowedModules,
    allowedHeaderMenus: roleDef.allowedHeaderMenus ?? ['admin_dashboard'],
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.auth = payload;
  if (payload.role === 'admin') {
    const perms = resolveAdminPermissions(payload);
    if (!perms.active) {
      res.status(403).json({ error: 'Your admin account is disabled or missing a valid role.' });
      return;
    }
    req.allowedModules = perms.allowedModules;
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator privileges required for this action.' });
      return;
    }
    next();
  });
}

export function requireModuleAccess(moduleKey: AdminModuleKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAdmin(req, res, () => {
      const db = getDb();
      const disabled = db.tenant.disabledModules || [];
      if (moduleKey !== 'users_roles' && disabled.includes(moduleKey)) {
        res.status(403).json({
          error: `The "${moduleKey}" module is currently disabled by the Super Administrator.`,
        });
        return;
      }
      const allowed = req.allowedModules || [];
      if (!allowed.includes(moduleKey)) {
        res.status(403).json({
          error: `Access denied: your assigned role does not permit access to "${moduleKey}".`,
        });
        return;
      }
      next();
    });
  };
}
