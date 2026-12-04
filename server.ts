import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  requireModuleAccess,
  resolveAdminPermissions,
  signSessionToken,
  verifyEnvPasscode,
  verifyFirebaseIdToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.js';
import {
  computeKpis,
  getDb,
  sanitizeAdminUser,
  sanitizeHomeowner,
  sanitizeSmtpSettings,
  saveDb,
} from './server/store.js';
import {
  isAllowedSmtpHost,
  notifyAnnouncementBroadcast,
  notifyPaymentReceipt,
  notifyTicketUpdate,
  sendTestEmail,
} from './server/mailer.js';
import { generateTenantAiResponse } from './server/ai.js';
import {
  ALL_ADMIN_MODULES,
  ALL_HEADER_MENUS,
  DEFAULT_DOCUMENT_CATEGORIES,
  type AdminModuleKey,
  type Announcement,
  type HeaderMenuKey,
  type HoaDocument,
  type LogoPresetKey,
  type PaymentCategory,
  type PaymentMethod,
  type PaymentTransaction,
  type RoleDefinition,
  type ServiceTicket,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from './src/types/hoa.js';

const PORT = Number(process.env.PORT) || 3000;
const VALID_MODULE_KEYS = new Set<AdminModuleKey>(ALL_ADMIN_MODULES.map((m) => m.key));
const VALID_HEADER_MENU_KEYS = new Set<HeaderMenuKey>(ALL_HEADER_MENUS.map((m) => m.key));
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

function isSuperAdminSession(
  auth: AuthenticatedRequest['auth'] | undefined,
  db: ReturnType<typeof getDb>
): boolean {
  if (!auth || auth.role !== 'admin') return false;
  if (auth.sub === 'env-admin' || auth.roleId === 'role-super-admin') return true;
  const matched = db.adminUsers.find((u) => u.id === (auth.adminUserId || auth.sub));
  return matched?.roleId === 'role-super-admin';
}

function sanitizeAnnouncementImageUrl(raw: unknown): { valid: boolean; value?: string } {
  if (raw === undefined) return { valid: true, value: undefined };
  if (raw === null) return { valid: true, value: '' };
  if (typeof raw !== 'string') return { valid: false };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, value: '' };
  if (SAFE_DATA_IMAGE_RE.test(trimmed) && trimmed.length <= 750_000) {
    return { valid: true, value: trimmed };
  }
  if (
    (trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('/assets/')) &&
    trimmed.length <= 1000
  ) {
    return { valid: true, value: trimmed };
  }
  return { valid: false };
}

function getAuthStatus() {
  const db = getDb();
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const anyUserClaimed = db.adminUsers.some((u) => Boolean(u.passwordHash));
  return {
    adminConfiguredViaEnv: Boolean(envPass),
    adminClaimed: Boolean(envPass || db.adminPasswordHash || anyUserClaimed),
  };
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatTodayDate(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function sanitizeModulesList(raw: unknown): AdminModuleKey[] {
  if (!Array.isArray(raw)) return [];
  const filtered = raw.filter(
    (item): item is AdminModuleKey =>
      typeof item === 'string' && VALID_MODULE_KEYS.has(item as AdminModuleKey)
  );
  return Array.from(new Set(filtered));
}

function sanitizeHeaderMenusList(raw: unknown): HeaderMenuKey[] {
  if (!Array.isArray(raw)) return [];
  const filtered = raw.filter(
    (item): item is HeaderMenuKey =>
      typeof item === 'string' && VALID_HEADER_MENU_KEYS.has(item as HeaderMenuKey)
  );
  return Array.from(new Set(filtered));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Auth status
  app.get('/api/auth/status', (_req, res) => {
    res.json(getAuthStatus());
  });

  // Exchange verified Firebase Google Auth ID Token for HOA Portal Session
  app.post('/api/auth/firebase-session', async (req, res) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      if (!idToken) {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }

      const verified = await verifyFirebaseIdToken(idToken);
      const db = getDb();
      const isOwnerAdmin = verified.email === 'mg.catuiran@gmail.com';
      const matchedAdmin = db.adminUsers.find(
        (u) => u.email.toLowerCase() === verified.email
      );

      if (isOwnerAdmin || matchedAdmin) {
        let adminRecord = matchedAdmin;
        if (!adminRecord && isOwnerAdmin) {
          adminRecord = {
            id: `adm-fb-${verified.uid.slice(0, 8)}`,
            name: verified.name || 'HOA Super Administrator',
            email: verified.email,
            roleId: 'role-super-admin',
            status: 'active',
            createdAt: new Date().toISOString(),
          };
          db.adminUsers.push(adminRecord);
          saveDb(db);
        }

        if (!adminRecord || adminRecord.status !== 'active') {
          res.status(403).json({ error: 'Administrator account is disabled.' });
          return;
        }

        const roleDef = db.roles.find((r) => r.id === adminRecord.roleId) ?? db.roles[0];
        const { token, expiresAt } = signSessionToken({
          sub: adminRecord.id,
          adminUserId: adminRecord.id,
          role: 'admin',
          roleId: roleDef.id,
          displayName: adminRecord.name,
          email: adminRecord.email,
        });

        res.json({
          token,
          role: 'admin',
          displayName: adminRecord.name,
          email: adminRecord.email,
          adminUserId: adminRecord.id,
          roleId: roleDef.id,
          roleName: roleDef.name,
          allowedModules: roleDef.allowedModules,
          allowedHeaderMenus: roleDef.allowedHeaderMenus ?? ['admin_dashboard'],
          expiresAt,
        });
        return;
      }

      let resident = db.homeowners.find(
        (h) => h.email.toLowerCase() === verified.email
      );
      if (!resident) {
        resident = {
          id: `ho-fb-${verified.uid.slice(0, 8)}`,
          name: verified.name || verified.email.split('@')[0],
          lot: 'Pending Lot',
          block: 'Resident',
          email: verified.email,
          phone: '0917-000-0000',
          status: 'active',
          monthlyDuesBalance: db.tenant.monthlyDuesAmount,
          otherCollectionsBalance: 0,
          bondsBalance: 0,
          lastPaidPeriod: 'New Member',
          accountActivated: true,
        };
        db.homeowners.push(resident);
        db.baseActiveHomeownersCount += 1;
        saveDb(db);
      }

      const unitLabel = `${resident.lot}, ${resident.block}`;
      const { token, expiresAt } = signSessionToken({
        sub: resident.id,
        role: 'homeowner',
        displayName: resident.name,
        email: resident.email,
        homeownerId: resident.id,
        unitLabel,
      });

      res.json({
        token,
        role: 'homeowner',
        displayName: resident.name,
        email: resident.email,
        homeownerId: resident.id,
        unitLabel,
        expiresAt,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Firebase session verification failed.';
      res.status(401).json({ error: message });
    }
  });

  // First-run one-time Super Admin claim when ADMIN_PASSCODE env is not configured
  app.post('/api/auth/setup-admin', (req, res) => {
    const db = getDb();
    const status = getAuthStatus();
    if (status.adminClaimed) {
      res.status(403).json({ error: 'Administrator account is already configured. Please sign in.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 80)
        : 'HOA Super Administrator';
    const email =
      typeof req.body?.email === 'string' && req.body.email.trim()
        ? req.body.email.trim().toLowerCase().slice(0, 120)
        : db.adminUsers[0]?.email || 'admin@acaciaheights-hoa.ph';

    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 6 and 128 characters.' });
      return;
    }

    const hashed = hashPassword(passcode);
    db.adminPasswordHash = hashed;

    if (db.adminUsers.length === 0) {
      db.adminUsers.push({
        id: 'adm-001',
        name,
        email,
        roleId: 'role-super-admin',
        status: 'active',
        passwordHash: hashed,
        createdAt: new Date().toISOString(),
      });
    } else {
      db.adminUsers[0].name = name;
      db.adminUsers[0].email = email;
      db.adminUsers[0].roleId = 'role-super-admin';
      db.adminUsers[0].status = 'active';
      db.adminUsers[0].passwordHash = hashed;
    }

    saveDb(db);

    const primaryAdmin = db.adminUsers[0];
    const superRole =
      db.roles.find((r) => r.id === primaryAdmin.roleId) ?? db.roles[0];

    const { token, expiresAt } = signSessionToken({
      sub: primaryAdmin.id,
      adminUserId: primaryAdmin.id,
      role: 'admin',
      roleId: primaryAdmin.roleId,
      displayName: primaryAdmin.name,
      email: primaryAdmin.email,
    });

    res.json({
      token,
      role: 'admin',
      displayName: primaryAdmin.name,
      email: primaryAdmin.email,
      adminUserId: primaryAdmin.id,
      roleId: primaryAdmin.roleId,
      roleName: superRole?.name || 'Super Administrator',
      allowedModules: superRole?.allowedModules || [],
      allowedHeaderMenus: superRole?.allowedHeaderMenus || [
        'admin_dashboard',
        'homeowner_portal',
        'service_tickets',
        'all_modules',
      ],
      expiresAt,
      authStatus: getAuthStatus(),
    });
  });

  // Sign in (Admin User or Homeowner)
  app.post('/api/auth/login', (req, res) => {
    const db = getDb();
    const role = req.body?.role === 'admin' ? 'admin' : 'homeowner';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Password or passcode is required.' });
      return;
    }

    if (role === 'admin') {
      const emailInput =
        typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const envPass = process.env.ADMIN_PASSCODE?.trim();

      // If ADMIN_PASSCODE env is set and email is blank or "admin", allow direct env passcode login
      if (envPass && (!emailInput || emailInput === 'admin') && verifyEnvPasscode(password, envPass)) {
        const superRole = db.roles.find((r) => r.id === 'role-super-admin') ?? db.roles[0];
        const { token, expiresAt } = signSessionToken({
          sub: 'env-admin',
          role: 'admin',
          roleId: superRole?.id || 'role-super-admin',
          displayName: 'HOA Administrator',
        });
        res.json({
          token,
          role: 'admin',
          displayName: 'HOA Administrator',
          roleId: superRole?.id || 'role-super-admin',
          roleName: superRole?.name || 'Super Administrator',
          allowedModules: superRole?.allowedModules || [],
          allowedHeaderMenus: superRole?.allowedHeaderMenus || [
            'admin_dashboard',
            'homeowner_portal',
            'service_tickets',
            'all_modules',
          ],
          expiresAt,
        });
        return;
      }

      if (!getAuthStatus().adminClaimed) {
        res.status(409).json({
          error: 'No administrator account configured yet. Complete first-run setup.',
          needsAdminSetup: true,
        });
        return;
      }

      // Match specific AdminUser by email, or fall back to primary super admin when email omitted
      const targetUser = emailInput
        ? db.adminUsers.find((u) => u.email.toLowerCase() === emailInput)
        : db.adminUsers[0];

      if (!targetUser) {
        res.status(401).json({ error: 'No admin account found for that email address.' });
        return;
      }

      if (targetUser.status !== 'active') {
        res.status(403).json({
          error: 'This admin user account has been disabled by an administrator.',
        });
        return;
      }

      const hashToCheck =
        targetUser.passwordHash ||
        (targetUser.id === db.adminUsers[0]?.id ? db.adminPasswordHash : undefined);

      const envMatch =
        Boolean(envPass) &&
        targetUser.id === db.adminUsers[0]?.id &&
        verifyEnvPasscode(password, envPass!);

      const hashMatch = Boolean(hashToCheck && verifyPassword(password, hashToCheck));

      if (!envMatch && !hashMatch) {
        res.status(401).json({ error: 'Incorrect administrator email or password.' });
        return;
      }

      const roleDef = db.roles.find((r) => r.id === targetUser.roleId);
      if (!roleDef) {
        res.status(403).json({ error: 'Your user has no assigned role. Contact Super Admin.' });
        return;
      }

      const { token, expiresAt } = signSessionToken({
        sub: targetUser.id,
        adminUserId: targetUser.id,
        role: 'admin',
        roleId: roleDef.id,
        displayName: targetUser.name,
        email: targetUser.email,
      });

      res.json({
        token,
        role: 'admin',
        displayName: targetUser.name,
        email: targetUser.email,
        adminUserId: targetUser.id,
        roleId: roleDef.id,
        roleName: roleDef.name,
        allowedModules: roleDef.allowedModules,
        allowedHeaderMenus: roleDef.allowedHeaderMenus ?? ['admin_dashboard'],
        expiresAt,
      });
      return;
    }

    // Homeowner login by email or unit identifier
    const identifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
    if (!identifier) {
      res.status(400).json({ error: 'Email or Lot/Block identifier is required.' });
      return;
    }

    const homeowner = db.homeowners.find(
      (h) =>
        h.email.toLowerCase() === identifier ||
        `${h.lot}, ${h.block}`.toLowerCase() === identifier ||
        `${h.lot} ${h.block}`.toLowerCase() === identifier
    );

    if (!homeowner) {
      res.status(401).json({ error: 'Homeowner account not found.' });
      return;
    }

    if (!homeowner.passwordHash) {
      res.status(403).json({
        error:
          'Digital account not yet activated. Use "Activate" to set your resident password.',
        needsActivation: true,
      });
      return;
    }

    if (!verifyPassword(password, homeowner.passwordHash)) {
      res.status(401).json({ error: 'Incorrect resident password.' });
      return;
    }

    const unitLabel = `${homeowner.lot}, ${homeowner.block}`;
    const { token, expiresAt } = signSessionToken({
      sub: homeowner.id,
      role: 'homeowner',
      displayName: homeowner.name,
      homeownerId: homeowner.id,
      unitLabel,
    });

    res.json({
      token,
      role: 'homeowner',
      displayName: homeowner.name,
      homeownerId: homeowner.id,
      unitLabel,
      expiresAt,
    });
  });

  // Homeowner Self-Registration / Digital Account Activation
  app.post('/api/auth/register-homeowner', (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const lot = typeof req.body?.lot === 'string' ? req.body.lot.trim() : '';
    const block = typeof req.body?.block === 'string' ? req.body.block.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!lot || !block || !email || password.length < 6) {
      res.status(400).json({
        error: 'Lot, Block, valid Email, and a password (min 6 characters) are required.',
      });
      return;
    }

    const existingUnit = db.homeowners.find(
      (h) =>
        h.lot.toLowerCase() === lot.toLowerCase() &&
        h.block.toLowerCase() === block.toLowerCase()
    );

    if (existingUnit) {
      if (existingUnit.passwordHash) {
        res.status(409).json({
          error: 'This residential unit already has an active digital account. Please sign in.',
        });
        return;
      }
      existingUnit.passwordHash = hashPassword(password);
      existingUnit.accountActivated = true;
      existingUnit.status = 'active';
      if (email) existingUnit.email = email;
      if (phone) existingUnit.phone = phone;
      if (name) existingUnit.name = name;
      saveDb(db);

      const unitLabel = `${existingUnit.lot}, ${existingUnit.block}`;
      const { token, expiresAt } = signSessionToken({
        sub: existingUnit.id,
        role: 'homeowner',
        displayName: existingUnit.name,
        homeownerId: existingUnit.id,
        unitLabel,
      });

      res.json({
        token,
        role: 'homeowner',
        displayName: existingUnit.name,
        homeownerId: existingUnit.id,
        unitLabel,
        expiresAt,
      });
      return;
    }

    if (!name) {
      res.status(400).json({ error: 'Full name is required for new unit registration.' });
      return;
    }

    if (db.homeowners.some((h) => h.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with that email already exists.' });
      return;
    }

    const newId = `ho-${String(db.homeowners.length + 1).padStart(3, '0')}`;
    const newHomeowner = {
      id: newId,
      name,
      lot,
      block,
      email,
      phone: phone || '0917-000-0000',
      status: 'active' as const,
      monthlyDuesBalance: db.tenant.monthlyDuesAmount,
      otherCollectionsBalance: 0,
      bondsBalance: 0,
      lastPaidPeriod: 'New Registration',
      accountActivated: true,
      passwordHash: hashPassword(password),
    };

    db.homeowners.push(newHomeowner);
    db.baseActiveHomeownersCount += 1;
    saveDb(db);

    const unitLabel = `${newHomeowner.lot}, ${newHomeowner.block}`;
    const { token, expiresAt } = signSessionToken({
      sub: newHomeowner.id,
      role: 'homeowner',
      displayName: newHomeowner.name,
      homeownerId: newHomeowner.id,
      unitLabel,
    });

    res.status(201).json({
      token,
      role: 'homeowner',
      displayName: newHomeowner.name,
      homeownerId: newHomeowner.id,
      unitLabel,
      expiresAt,
    });
  });

  // Public preview overview (no sensitive PII, credentials, or payroll leaked)
  app.get('/api/overview', (_req, res) => {
    const db = getDb();
    const kpis = computeKpis(db);
    const sample = db.homeowners[0];

    res.json({
      tenant: db.tenant,
      kpis,
      collectionsTrend: db.collectionsTrend,
      recentPaymentsSummary: db.payments.slice(0, 6).map((p) => ({
        id: p.id,
        unitLabel: p.unitLabel,
        category: p.category,
        period: p.period,
        amount: p.amount,
        method: p.method,
        status: p.status,
        paidAt: p.paidAt,
      })),
      announcements: db.announcements,
      documents: db.documents,
      sampleResidentAccount: sample
        ? {
            id: sample.id,
            name: sample.name,
            unitLabel: `${sample.lot}, ${sample.block}`,
            monthlyDuesBalance: sample.monthlyDuesBalance,
            otherCollectionsBalance: sample.otherCollectionsBalance,
            bondsBalance: sample.bondsBalance,
            lastPaidPeriod: sample.lastPaidPeriod,
          }
        : {
            id: 'ho-sample',
            name: 'Resident Account',
            unitLabel: 'Lot 1, Block 1',
            monthlyDuesBalance: 0,
            otherCollectionsBalance: 0,
            bondsBalance: 0,
            lastPaidPeriod: 'Current',
          },
      authStatus: getAuthStatus(),
    });
  });

  // Authenticated full/role-scoped portal payload
  app.get('/api/portal', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const auth = req.auth!;
    const kpis = computeKpis(db);

    if (auth.role === 'admin') {
      const perms = resolveAdminPermissions(auth);
      const disabledSet = new Set<AdminModuleKey>(
        (db.tenant.disabledModules || []).filter((m) => m !== 'users_roles')
      );
      const activeAllowedModules = perms.allowedModules.filter((m) => !disabledSet.has(m));
      const allowed = new Set<AdminModuleKey>(activeAllowedModules);

      const canSeeHomeowners =
        allowed.has('homeowners') ||
        allowed.has('billing') ||
        allowed.has('soa') ||
        allowed.has('payments') ||
        allowed.has('reports');

      const canSeePayments =
        allowed.has('payments') ||
        allowed.has('billing') ||
        allowed.has('soa') ||
        allowed.has('reports') ||
        allowed.has('dashboard');

      const callerIsSuperAdmin = isSuperAdminSession(auth, db);

      res.json({
        tenant: db.tenant,
        kpis,
        collectionsTrend: db.collectionsTrend,
        homeowners: canSeeHomeowners ? db.homeowners.map(sanitizeHomeowner) : [],
        payments: canSeePayments ? db.payments : [],
        tickets: allowed.has('tickets') || allowed.has('dashboard') ? db.tickets : [],
        announcements:
          allowed.has('announcements') || allowed.has('dashboard') ? db.announcements : [],
        documents: allowed.has('documents') ? db.documents : [],
        workforce: allowed.has('workforce') ? db.workforce : [],
        adminUsers: allowed.has('users_roles')
          ? (callerIsSuperAdmin
              ? db.adminUsers
              : db.adminUsers.filter((u) => u.roleId !== 'role-super-admin' && u.id !== 'adm-001')
            ).map(sanitizeAdminUser)
          : [],
        roles: allowed.has('users_roles')
          ? callerIsSuperAdmin
            ? db.roles
            : db.roles.filter((r) => r.id !== 'role-super-admin')
          : [],
        allowedModules: activeAllowedModules,
        allowedHeaderMenus: perms.allowedHeaderMenus,
        smtp: allowed.has('smtp') ? sanitizeSmtpSettings(db.smtp) : undefined,
        authStatus: getAuthStatus(),
      });
      return;
    }

    const resident = db.homeowners.find((h) => h.id === auth.homeownerId);
    if (!resident) {
      res.status(404).json({ error: 'Resident profile not found.' });
      return;
    }

    res.json({
      tenant: db.tenant,
      kpis,
      collectionsTrend: db.collectionsTrend,
      homeowners: [sanitizeHomeowner(resident)],
      payments: db.payments.filter((p) => p.homeownerId === resident.id),
      tickets: db.tickets.filter((t) => t.homeownerId === resident.id),
      announcements: db.announcements,
      documents: db.documents,
      workforce: [],
      authStatus: getAuthStatus(),
    });
  });

  // Hydrate runtime DB from persisted Cloud Firestore snapshot (Admin only)
  app.post('/api/portal/hydrate', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body ?? {};
    if (body.tenant && typeof body.tenant === 'object') {
      db.tenant = { ...db.tenant, ...body.tenant };
    }
    if (typeof body.baseActiveHomeownersCount === 'number' && body.baseActiveHomeownersCount >= 0) {
      db.baseActiveHomeownersCount = body.baseActiveHomeownersCount;
    }
    if (typeof body.baseCollectionsThisMonth === 'number' && body.baseCollectionsThisMonth >= 0) {
      db.baseCollectionsThisMonth = body.baseCollectionsThisMonth;
    }
    if (Array.isArray(body.collectionsTrend) && body.collectionsTrend.length > 0) {
      db.collectionsTrend = body.collectionsTrend;
    }
    if (Array.isArray(body.roles) && body.roles.length > 0) {
      const existingSuperRole = db.roles.find((r) => r.id === 'role-super-admin');
      const incomingHasSuper = body.roles.some((r: any) => r?.id === 'role-super-admin');
      db.roles =
        !incomingHasSuper && existingSuperRole
          ? [existingSuperRole, ...body.roles]
          : body.roles;
    }
    if (Array.isArray(body.adminUsers) && body.adminUsers.length > 0) {
      const existingHashes = new Map(db.adminUsers.map((u) => [u.id, u.passwordHash]));
      const existingSupers = db.adminUsers.filter(
        (u) => u.roleId === 'role-super-admin' || u.id === 'adm-001'
      );
      const hydrated = body.adminUsers.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        roleId: u.roleId,
        status: u.status,
        createdAt: u.createdAt,
        passwordHash: existingHashes.get(u.id),
      }));
      const missingSupers = existingSupers.filter(
        (su) => !hydrated.some((hu: any) => hu.id === su.id)
      );
      db.adminUsers = [...missingSupers, ...hydrated];
    }
    if (Array.isArray(body.homeowners)) {
      const existingHashes = new Map(db.homeowners.map((h) => [h.id, h.passwordHash]));
      db.homeowners = body.homeowners.map((h: any) => ({
        ...h,
        passwordHash: existingHashes.get(h.id),
      }));
    }
    if (Array.isArray(body.payments)) {
      db.payments = body.payments;
    }
    if (Array.isArray(body.tickets)) {
      db.tickets = body.tickets;
    }
    if (Array.isArray(body.announcements)) {
      db.announcements = body.announcements;
    }
    if (Array.isArray(body.documents) && body.documents.length > 0) {
      db.documents = body.documents;
    }
    if (Array.isArray(body.workforce) && body.workforce.length > 0) {
      db.workforce = body.workforce;
    }
    if (body.smtp && typeof body.smtp === 'object') {
      const existingPwd = db.smtp.password;
      const { hasPassword: _ignored, password: _ignored2, ...restSmtp } = body.smtp;
      db.smtp = { ...db.smtp, ...restSmtp, password: existingPwd };
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN USERS & ROLES SETTINGS (Protected by 'users_roles' module permission)
  // =========================================================================
  app.get('/api/admin-users', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    res.json({
      adminUsers: (callerIsSuperAdmin
        ? db.adminUsers
        : db.adminUsers.filter((u) => u.roleId !== 'role-super-admin' && u.id !== 'adm-001')
      ).map(sanitizeAdminUser),
      roles: callerIsSuperAdmin
        ? db.roles
        : db.roles.filter((r) => r.id !== 'role-super-admin'),
    });
  });

  app.post('/api/admin-users', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const roleId = typeof req.body?.roleId === 'string' ? req.body.roleId.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !email || !roleId || password.length < 6) {
      res.status(400).json({
        error: 'Name, Email, Role, and Password (min 6 characters) are required.',
      });
      return;
    }

    if (!callerIsSuperAdmin && roleId === 'role-super-admin') {
      res.status(403).json({
        error: 'Only a Super Administrator can assign the Super Administrator role.',
      });
      return;
    }

    if (!db.roles.some((r) => r.id === roleId)) {
      res.status(400).json({ error: 'Selected role does not exist.' });
      return;
    }

    if (db.adminUsers.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An admin user with that email already exists.' });
      return;
    }

    const newUser = {
      id: `adm-${Date.now().toString().slice(-6)}`,
      name: name.slice(0, 80),
      email: email.slice(0, 120),
      roleId,
      status: 'active' as const,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    db.adminUsers.push(newUser);
    saveDb(db);
    res.status(201).json({ adminUser: sanitizeAdminUser(newUser) });
  });

  app.patch('/api/admin-users/:id', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    const target = db.adminUsers.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Admin user not found.' });
      return;
    }

    if (
      !callerIsSuperAdmin &&
      (target.roleId === 'role-super-admin' ||
        target.id === 'adm-001' ||
        req.body?.roleId === 'role-super-admin')
    ) {
      res.status(403).json({
        error: 'Super Administrator accounts and roles cannot be viewed or modified by other roles.',
      });
      return;
    }

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      target.name = req.body.name.trim().slice(0, 80);
    }

    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
      const nextEmail = req.body.email.trim().toLowerCase().slice(0, 120);
      if (db.adminUsers.some((u) => u.id !== target.id && u.email.toLowerCase() === nextEmail)) {
        res.status(409).json({ error: 'Another admin user already uses that email address.' });
        return;
      }
      target.email = nextEmail;
    }

    if (typeof req.body?.roleId === 'string') {
      if (!db.roles.some((r) => r.id === req.body.roleId)) {
        res.status(400).json({ error: 'Invalid role selected.' });
        return;
      }
      target.roleId = req.body.roleId;
    }

    if (req.body?.status === 'active' || req.body?.status === 'disabled') {
      if (target.id === 'adm-001' && req.body.status === 'disabled') {
        res.status(400).json({ error: 'Primary Super Administrator cannot be disabled.' });
        return;
      }
      target.status = req.body.status;
    }

    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      if (req.body.password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      target.passwordHash = hashPassword(req.body.password);
      if (target.id === 'adm-001') {
        db.adminPasswordHash = target.passwordHash;
      }
    }

    saveDb(db);
    res.json({ adminUser: sanitizeAdminUser(target) });
  });

  app.delete('/api/admin-users/:id', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    if (req.params.id === 'adm-001') {
      res.status(400).json({ error: 'Primary Super Administrator account cannot be deleted.' });
      return;
    }
    const idx = db.adminUsers.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Admin user not found.' });
      return;
    }
    if (!callerIsSuperAdmin && db.adminUsers[idx].roleId === 'role-super-admin') {
      res.status(403).json({
        error: 'Super Administrator accounts cannot be deleted by other roles.',
      });
      return;
    }
    db.adminUsers.splice(idx, 1);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // Roles & Page Access Matrix
  app.get('/api/roles', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    res.json({
      roles: callerIsSuperAdmin
        ? db.roles
        : db.roles.filter((r) => r.id !== 'role-super-admin'),
    });
  });

  app.post('/api/roles', requireModuleAccess('users_roles'), (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const allowedModules = sanitizeModulesList(req.body?.allowedModules);
    const allowedHeaderMenus = Array.isArray(req.body?.allowedHeaderMenus)
      ? sanitizeHeaderMenusList(req.body.allowedHeaderMenus)
      : (['admin_dashboard'] as HeaderMenuKey[]);

    if (!name) {
      res.status(400).json({ error: 'Role name is required.' });
      return;
    }
    if (allowedModules.length === 0) {
      res.status(400).json({ error: 'Select at least one allowed page for this role.' });
      return;
    }

    const newRole: RoleDefinition = {
      id: `role-${Date.now().toString().slice(-6)}`,
      name: name.slice(0, 60),
      description: description.slice(0, 200),
      allowedModules,
      allowedHeaderMenus,
    };

    db.roles.push(newRole);
    saveDb(db);
    res.status(201).json({ role: newRole });
  });

  app.patch('/api/roles/:id', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    const target = db.roles.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Role not found.' });
      return;
    }
    if (!callerIsSuperAdmin && target.id === 'role-super-admin') {
      res.status(403).json({
        error: 'Super Administrator role & access cannot be viewed or modified by other roles.',
      });
      return;
    }

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      target.name = req.body.name.trim().slice(0, 60);
    }
    if (typeof req.body?.description === 'string') {
      target.description = req.body.description.trim().slice(0, 200);
    }
    if (Array.isArray(req.body?.allowedModules)) {
      let modules = sanitizeModulesList(req.body.allowedModules);
      if (target.id === 'role-super-admin' && !modules.includes('users_roles')) {
        modules = [...modules, 'users_roles'];
      }
      if (modules.length === 0) {
        res.status(400).json({ error: 'A role must have at least one permitted page.' });
        return;
      }
      target.allowedModules = modules;
    }
    if (Array.isArray(req.body?.allowedHeaderMenus)) {
      let headerMenus = sanitizeHeaderMenusList(req.body.allowedHeaderMenus);
      if (target.id === 'role-super-admin' && !headerMenus.includes('admin_dashboard')) {
        headerMenus = ['admin_dashboard', ...headerMenus];
      }
      target.allowedHeaderMenus = headerMenus;
    }

    saveDb(db);
    res.json({ role: target });
  });

  // Super Admin: Enable or Disable System Modules globally
  app.patch('/api/system-modules', requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const auth = req.auth!;
    if (!isSuperAdminSession(auth, db)) {
      res.status(403).json({
        error: 'Only the Super Administrator can enable or disable system modules.',
      });
      return;
    }

    if (!Array.isArray(req.body?.disabledModules)) {
      res.status(400).json({ error: 'disabledModules array is required.' });
      return;
    }

    const sanitized = sanitizeModulesList(req.body.disabledModules).filter(
      (m) => m !== 'users_roles'
    );
    db.tenant.disabledModules = sanitized;
    saveDb(db);
    res.json({ tenant: db.tenant, disabledModules: sanitized });
  });

  app.delete('/api/roles/:id', requireModuleAccess('users_roles'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const callerIsSuperAdmin = isSuperAdminSession(req.auth, db);
    const target = db.roles.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Role not found.' });
      return;
    }
    if (!callerIsSuperAdmin && target.id === 'role-super-admin') {
      res.status(403).json({
        error: 'Super Administrator role cannot be viewed or deleted by other roles.',
      });
      return;
    }
    if (target.isSystem) {
      res.status(400).json({ error: 'System Super Administrator role cannot be deleted.' });
      return;
    }
    if (db.adminUsers.some((u) => u.roleId === target.id)) {
      res.status(400).json({
        error: 'Reassign users away from this role before deleting it.',
      });
      return;
    }
    db.roles = db.roles.filter((r) => r.id !== target.id);
    saveDb(db);
    res.json({ deletedId: target.id });
  });

  // =========================================================================
  // SYSTEM CUSTOMIZATION (Branding, Logo, Colors, Payment IDs)
  // =========================================================================
  app.patch('/api/tenant', requireModuleAccess('customize'), (req, res) => {
    const db = getDb();
    const body = req.body ?? {};
    const stringFields = [
      'hoaName',
      'subdivisionName',
      'brandName',
      'brandSubtitle',
      'currencySymbol',
      'gcashMerchantNumber',
      'gcashMerchantName',
      'mayaMerchantNumber',
      'qrPhMerchantId',
      'officeAddress',
      'contactEmail',
      'contactPhone',
    ] as const;

    for (const field of stringFields) {
      if (typeof body[field] === 'string' && body[field].trim()) {
        db.tenant[field] = body[field].trim().slice(0, 140);
      }
    }

    if (typeof body.monthlyDuesAmount === 'number' && Number.isFinite(body.monthlyDuesAmount)) {
      if (body.monthlyDuesAmount >= 100 && body.monthlyDuesAmount <= 100000) {
        db.tenant.monthlyDuesAmount = Math.round(body.monthlyDuesAmount);
      }
    }

    if (
      body.accentTheme === 'teal' ||
      body.accentTheme === 'emerald' ||
      body.accentTheme === 'navy' ||
      body.accentTheme === 'amber'
    ) {
      db.tenant.accentTheme = body.accentTheme;
    }

    if (typeof body.primaryColor === 'string' && HEX_COLOR_RE.test(body.primaryColor.trim())) {
      db.tenant.primaryColor = body.primaryColor.trim();
    }
    if (typeof body.sidebarColor === 'string' && HEX_COLOR_RE.test(body.sidebarColor.trim())) {
      db.tenant.sidebarColor = body.sidebarColor.trim();
    }
    if (typeof body.accentColor === 'string' && HEX_COLOR_RE.test(body.accentColor.trim())) {
      db.tenant.accentColor = body.accentColor.trim();
    }

    if (body.logoType === 'preset' || body.logoType === 'custom') {
      db.tenant.logoType = body.logoType;
    }

    const validPresets: LogoPresetKey[] = [
      'shield_house',
      'palm_estate',
      'modern_gate',
      'leaf_crest',
    ];
    if (validPresets.includes(body.logoPreset)) {
      db.tenant.logoPreset = body.logoPreset;
    }

    if (body.logoType === 'preset') {
      if (body.customLogoDataUrl === '') {
        db.tenant.customLogoDataUrl = undefined;
      }
    } else if (typeof body.customLogoDataUrl === 'string' && body.customLogoDataUrl.length > 0) {
      if (
        body.customLogoDataUrl.length > 800_000 ||
        !SAFE_DATA_IMAGE_RE.test(body.customLogoDataUrl)
      ) {
        res.status(400).json({
          error: 'Custom logo must be a PNG, JPG, or WebP image under 500 KB.',
        });
        return;
      }
      db.tenant.customLogoDataUrl = body.customLogoDataUrl;
    }

    if (Array.isArray(body.documentCategories)) {
      const rawCategories: string[] = (body.documentCategories as unknown[])
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim().slice(0, 60))
        .filter((c) => c.length > 0);
      const cleaned: string[] = Array.from(new Set<string>(rawCategories)).slice(0, 25);
      if (cleaned.length === 0) {
        res.status(400).json({ error: 'At least one document category is required.' });
        return;
      }
      db.tenant.documentCategories = cleaned;
    }

    saveDb(db);
    res.json({ tenant: db.tenant });
  });

  // =========================================================================
  // SMTP & EMAIL NOTIFICATION SETTINGS (Protected by 'smtp' module permission)
  // =========================================================================
  app.get('/api/smtp', requireModuleAccess('smtp'), (_req, res) => {
    const db = getDb();
    res.json({ smtp: sanitizeSmtpSettings(db.smtp) });
  });

  app.patch('/api/smtp', requireModuleAccess('smtp'), (req, res) => {
    const db = getDb();
    const body = req.body ?? {};

    if (typeof body.enabled === 'boolean') {
      db.smtp.enabled = body.enabled;
    }
    if (typeof body.host === 'string') {
      const host = body.host.trim();
      if (host && !isAllowedSmtpHost(host)) {
        res.status(400).json({ error: 'Enter a valid public SMTP server hostname (e.g. smtp.gmail.com).' });
        return;
      }
      db.smtp.host = host;
    }
    if (typeof body.port === 'number' && Number.isInteger(body.port)) {
      if (body.port < 1 || body.port > 65535) {
        res.status(400).json({ error: 'SMTP port must be between 1 and 65535.' });
        return;
      }
      db.smtp.port = body.port;
    }
    if (typeof body.secure === 'boolean') {
      db.smtp.secure = body.secure;
    }
    if (typeof body.username === 'string') {
      db.smtp.username = body.username.trim().slice(0, 160);
    }
    if (body.clearPassword === true) {
      db.smtp.password = undefined;
    } else if (typeof body.password === 'string' && body.password.length > 0) {
      db.smtp.password = body.password.slice(0, 256);
    }
    if (typeof body.fromName === 'string') {
      db.smtp.fromName = body.fromName.trim().slice(0, 120) || db.tenant.hoaName;
    }
    if (typeof body.fromEmail === 'string') {
      db.smtp.fromEmail = body.fromEmail.trim().slice(0, 160);
    }
    if (typeof body.autoNotifyPayments === 'boolean') {
      db.smtp.autoNotifyPayments = body.autoNotifyPayments;
    }
    if (typeof body.autoNotifyAnnouncements === 'boolean') {
      db.smtp.autoNotifyAnnouncements = body.autoNotifyAnnouncements;
    }
    if (typeof body.autoNotifyTickets === 'boolean') {
      db.smtp.autoNotifyTickets = body.autoNotifyTickets;
    }

    saveDb(db);
    res.json({ smtp: sanitizeSmtpSettings(db.smtp) });
  });

  app.post('/api/smtp/test', requireModuleAccess('smtp'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const toEmail =
      typeof req.body?.testEmail === 'string' && req.body.testEmail.trim()
        ? req.body.testEmail.trim()
        : req.auth?.email || db.tenant.contactEmail;

    if (!toEmail || !toEmail.includes('@')) {
      res.status(400).json({ error: 'Provide a valid recipient email address for the SMTP test.' });
      return;
    }

    try {
      const result = await sendTestEmail(db, toEmail);
      db.smtp.lastTestedAt = new Date().toISOString();
      db.smtp.lastTestStatus = `Verified (${toEmail})`;
      saveDb(db);
      res.json({
        ok: true,
        message: `Test notification sent successfully to ${toEmail} (ID: ${result.messageId}).`,
        smtp: sanitizeSmtpSettings(db.smtp),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP connection failed.';
      db.smtp.lastTestedAt = new Date().toISOString();
      db.smtp.lastTestStatus = `Failed: ${msg.slice(0, 120)}`;
      saveDb(db);
      res.status(400).json({
        error: `SMTP test failed: ${msg}`,
        smtp: sanitizeSmtpSettings(db.smtp),
      });
    }
  });

  // Add Homeowner
  app.post('/api/homeowners', requireModuleAccess('homeowners'), (req, res) => {
    const db = getDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const lot = typeof req.body?.lot === 'string' ? req.body.lot.trim() : '';
    const block = typeof req.body?.block === 'string' ? req.body.block.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const monthlyDuesBalance = Number(req.body?.monthlyDuesBalance ?? db.tenant.monthlyDuesAmount);
    const otherCollectionsBalance = Number(req.body?.otherCollectionsBalance ?? 0);
    const bondsBalance = Number(req.body?.bondsBalance ?? 0);

    if (!name || !lot || !block || !email) {
      res.status(400).json({ error: 'Name, Lot, Block, and Email are required.' });
      return;
    }

    const newHomeowner = {
      id: `ho-${Date.now().toString().slice(-6)}`,
      name,
      lot,
      block,
      email,
      phone: phone || '0917-000-0000',
      status: 'pending_activation' as const,
      monthlyDuesBalance: Number.isFinite(monthlyDuesBalance) ? Math.max(0, monthlyDuesBalance) : 0,
      otherCollectionsBalance: Number.isFinite(otherCollectionsBalance)
        ? Math.max(0, otherCollectionsBalance)
        : 0,
      bondsBalance: Number.isFinite(bondsBalance) ? Math.max(0, bondsBalance) : 0,
      lastPaidPeriod: 'Pending',
      accountActivated: false,
    };

    db.homeowners.unshift(newHomeowner);
    db.baseActiveHomeownersCount += 1;
    saveDb(db);

    res.status(201).json({ homeowner: sanitizeHomeowner(newHomeowner), kpis: computeKpis(db) });
  });

  // Update Homeowner Profile / Balances
  app.patch('/api/homeowners/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const auth = req.auth!;
    const target = db.homeowners.find((h) => h.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Homeowner not found.' });
      return;
    }

    if (auth.role !== 'admin') {
      if (auth.homeownerId !== target.id) {
        res.status(403).json({ error: 'You may only update your own homeowner profile.' });
        return;
      }
    } else if (
      !req.allowedModules?.includes('homeowners') &&
      !req.allowedModules?.includes('billing')
    ) {
      res.status(403).json({
        error: 'Access denied: your role does not permit modifying homeowner records.',
      });
      return;
    }

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      target.name = req.body.name.trim().slice(0, 100);
    }
    if (typeof req.body?.email === 'string' && req.body.email.trim()) {
      target.email = req.body.email.trim().toLowerCase().slice(0, 120);
    }
    if (typeof req.body?.phone === 'string' && req.body.phone.trim()) {
      target.phone = req.body.phone.trim().slice(0, 40);
    }

    if (auth.role === 'admin') {
      if (typeof req.body?.lot === 'string' && req.body.lot.trim()) {
        target.lot = req.body.lot.trim().slice(0, 40);
      }
      if (typeof req.body?.block === 'string' && req.body.block.trim()) {
        target.block = req.body.block.trim().slice(0, 40);
      }
      if (typeof req.body?.lastPaidPeriod === 'string' && req.body.lastPaidPeriod.trim()) {
        target.lastPaidPeriod = req.body.lastPaidPeriod.trim().slice(0, 40);
      }
      if (typeof req.body?.monthlyDuesBalance === 'number' && req.body.monthlyDuesBalance >= 0) {
        target.monthlyDuesBalance = Math.round(req.body.monthlyDuesBalance);
      }
      if (
        typeof req.body?.otherCollectionsBalance === 'number' &&
        req.body.otherCollectionsBalance >= 0
      ) {
        target.otherCollectionsBalance = Math.round(req.body.otherCollectionsBalance);
      }
      if (typeof req.body?.bondsBalance === 'number' && req.body.bondsBalance >= 0) {
        target.bondsBalance = Math.round(req.body.bondsBalance);
      }
      if (
        req.body?.status === 'active' ||
        req.body?.status === 'inactive' ||
        req.body?.status === 'pending_activation'
      ) {
        target.status = req.body.status;
      }
    }

    saveDb(db);
    res.json({ homeowner: sanitizeHomeowner(target), kpis: computeKpis(db) });
  });

  // Delete Homeowner (Admin with homeowners or billing module)
  app.delete('/api/homeowners/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    if (
      !req.allowedModules?.includes('homeowners') &&
      !req.allowedModules?.includes('billing')
    ) {
      res.status(403).json({
        error: 'Access denied: your role does not permit deleting homeowner records.',
      });
      return;
    }

    const db = getDb();
    const idx = db.homeowners.findIndex((h) => h.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Homeowner not found.' });
      return;
    }

    db.homeowners.splice(idx, 1);
    db.baseActiveHomeownersCount = Math.max(db.homeowners.length, db.baseActiveHomeownersCount - 1);
    saveDb(db);
    res.json({ deletedId: req.params.id, kpis: computeKpis(db) });
  });

  // Generate QR PH / GCash / Maya Payment Intent
  app.post('/api/payments/intent', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      if ((db.tenant.disabledModules || []).includes('payments')) {
        res.status(403).json({
          error: 'Payments module is currently disabled by the Super Administrator.',
        });
        return;
      }
      const auth = req.auth!;
      if (
        auth.role === 'admin' &&
        !req.allowedModules?.includes('payments') &&
        !req.allowedModules?.includes('billing')
      ) {
        res.status(403).json({
          error: 'Access denied: your role cannot initiate payment collections.',
        });
        return;
      }

      const method = (req.body?.method || 'QR PH') as PaymentMethod;
      const amount = Number(req.body?.amount);
      const homeownerId =
        auth.role === 'admin' && typeof req.body?.homeownerId === 'string'
          ? req.body.homeownerId
          : auth.homeownerId;

      if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) {
        res.status(400).json({ error: 'Enter a valid payment amount between ₱1 and ₱500,000.' });
        return;
      }

      const resident = db.homeowners.find((h) => h.id === homeownerId) ?? db.homeowners[0];
      const prefix = method === 'GCash' ? 'GC' : method === 'Maya' ? 'MY' : 'QRPH';
      const referenceNo = `${prefix}-${Date.now().toString().slice(-8)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      const qrPayload = JSON.stringify({
        standard: 'QR-PH-EMV',
        channel: method,
        merchantId: db.tenant.qrPhMerchantId,
        merchantName: db.tenant.gcashMerchantName,
        accountNumber:
          method === 'Maya' ? db.tenant.mayaMerchantNumber : db.tenant.gcashMerchantNumber,
        amountPHP: amount.toFixed(2),
        unit: `${resident.lot}, ${resident.block}`,
        referenceNo,
      });

      const qrDataUrl = await QRCode.toDataURL(qrPayload, {
        width: 240,
        margin: 1,
        color: {
          dark: db.tenant.sidebarColor || '#0B253A',
          light: '#FFFFFF',
        },
      });

      res.json({
        referenceNo,
        method,
        amount,
        merchantName: db.tenant.gcashMerchantName,
        merchantNumber:
          method === 'Maya' ? db.tenant.mayaMerchantNumber : db.tenant.gcashMerchantNumber,
        qrPhMerchantId: db.tenant.qrPhMerchantId,
        qrDataUrl,
        expiresInSeconds: 600,
      });
    } catch (err) {
      console.error('QR generation failed:', err);
      res.status(500).json({ error: 'Unable to generate payment QR code.' });
    }
  });

  // Confirm GCash / Maya / QR PH Payment or Record Manual Payment
  app.post('/api/payments/confirm', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if ((db.tenant.disabledModules || []).includes('payments')) {
      res.status(403).json({
        error: 'Payments module is currently disabled by the Super Administrator.',
      });
      return;
    }
    const auth = req.auth!;
    if (
      auth.role === 'admin' &&
      !req.allowedModules?.includes('payments') &&
      !req.allowedModules?.includes('billing')
    ) {
      res.status(403).json({
        error: 'Access denied: your role does not permit posting payments.',
      });
      return;
    }

    const targetHomeownerId =
      auth.role === 'admin' && typeof req.body?.homeownerId === 'string'
        ? req.body.homeownerId
        : auth.homeownerId;

    const resident = db.homeowners.find((h) => h.id === targetHomeownerId);
    if (!resident) {
      res.status(404).json({ error: 'Target homeowner not found.' });
      return;
    }

    if (auth.role !== 'admin' && auth.homeownerId !== resident.id) {
      res.status(403).json({ error: 'You may only submit payments for your own unit.' });
      return;
    }

    const amount = Number(req.body?.amount);
    const method = req.body?.method as PaymentMethod;
    const category = (req.body?.category || 'Monthly Dues') as PaymentCategory;
    const period =
      typeof req.body?.period === 'string' && req.body.period.trim()
        ? req.body.period.trim()
        : 'Jul 2025';
    const referenceNo =
      typeof req.body?.referenceNo === 'string' && req.body.referenceNo.trim()
        ? req.body.referenceNo.trim()
        : method === 'Manual Payment'
          ? `MAN-${Date.now().toString().slice(-8)}`
          : `REF-${Date.now().toString().slice(-8)}`;

    if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) {
      res.status(400).json({ error: 'Invalid payment amount.' });
      return;
    }

    const allowedMethods: PaymentMethod[] = [
      'GCash',
      'Maya',
      'QR PH',
      'Manual Payment',
      'Cash / Check',
    ];
    if (!allowedMethods.includes(method)) {
      res.status(400).json({ error: 'Unsupported payment method.' });
      return;
    }

    if ((method === 'Cash / Check' || method === 'Manual Payment') && auth.role !== 'admin') {
      res.status(403).json({ error: 'Only HOA administrators can record manual payments.' });
      return;
    }

    let remaining = Math.round(amount);
    if (category === 'Monthly Dues') {
      const deduct = Math.min(resident.monthlyDuesBalance, remaining);
      resident.monthlyDuesBalance -= deduct;
      remaining -= deduct;
      resident.lastPaidPeriod = period;
    } else if (category === 'Construction Bond') {
      const deduct = Math.min(resident.bondsBalance, remaining);
      resident.bondsBalance -= deduct;
      remaining -= deduct;
    } else {
      const deduct = Math.min(resident.otherCollectionsBalance, remaining);
      resident.otherCollectionsBalance -= deduct;
      remaining -= deduct;
    }

    if (remaining > 0 && resident.monthlyDuesBalance > 0) {
      const deduct = Math.min(resident.monthlyDuesBalance, remaining);
      resident.monthlyDuesBalance -= deduct;
      remaining -= deduct;
    }

    const lastName = resident.name.split(' ').slice(-1)[0] || resident.name;
    const nextOrSeq = 892 + db.payments.length;
    const transaction: PaymentTransaction = {
      id: `pay-${Date.now()}`,
      orNumber: `OR-2025-0${nextOrSeq}`,
      homeownerId: resident.id,
      homeownerName: resident.name,
      unitLabel: `${resident.lot}, ${resident.block} - ${lastName}`,
      category,
      period,
      amount: Math.round(amount),
      method,
      referenceNo,
      status: 'Paid',
      paidAt: new Date().toISOString(),
    };

    db.payments.unshift(transaction);
    db.baseCollectionsThisMonth += transaction.amount;
    const lastTrend = db.collectionsTrend[db.collectionsTrend.length - 1];
    if (lastTrend) {
      lastTrend.collected += transaction.amount;
    }

    saveDb(db);
    const emailNotification = await notifyPaymentReceipt(db, resident, transaction);

    res.status(201).json({
      transaction,
      homeowner: sanitizeHomeowner(resident),
      kpis: computeKpis(db),
      collectionsTrend: db.collectionsTrend,
      emailNotification,
    });
  });

  // Refund a Payment
  app.post('/api/payments/:id/refund', requireModuleAccess('payments'), (req, res) => {
    const db = getDb();
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }
    if (payment.status === 'Refunded') {
      res.status(400).json({ error: 'This payment has already been refunded.' });
      return;
    }

    payment.status = 'Refunded';
    db.baseCollectionsThisMonth = Math.max(0, db.baseCollectionsThisMonth - payment.amount);
    const lastTrend = db.collectionsTrend[db.collectionsTrend.length - 1];
    if (lastTrend) {
      lastTrend.collected = Math.max(0, lastTrend.collected - payment.amount);
    }

    const resident = db.homeowners.find((h) => h.id === payment.homeownerId);
    if (resident) {
      if (payment.category === 'Monthly Dues') {
        resident.monthlyDuesBalance += payment.amount;
      } else if (payment.category === 'Construction Bond') {
        resident.bondsBalance += payment.amount;
      } else {
        resident.otherCollectionsBalance += payment.amount;
      }
    }

    saveDb(db);
    res.json({
      transaction: payment,
      homeowner: resident ? sanitizeHomeowner(resident) : null,
      kpis: computeKpis(db),
      collectionsTrend: db.collectionsTrend,
    });
  });

  // Update a Payment Transaction
  app.patch('/api/payments/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if ((db.tenant.disabledModules || []).includes('payments')) {
      res.status(403).json({
        error: 'Payments module is currently disabled by the Super Administrator.',
      });
      return;
    }
    if (
      !req.allowedModules?.includes('payments') &&
      !req.allowedModules?.includes('billing')
    ) {
      res.status(403).json({
        error: 'Access denied: your role does not permit editing payment records.',
      });
      return;
    }

    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }

    const prevAmount = payment.amount;
    const prevStatus = payment.status;

    const allowedCategories: PaymentCategory[] = [
      'Monthly Dues',
      'Other Collections',
      'Construction Bond',
      'Clubhouse Rental',
      'Sticker Fee',
    ];
    if (allowedCategories.includes(req.body?.category)) {
      payment.category = req.body.category;
    }

    const allowedMethods: PaymentMethod[] = [
      'GCash',
      'Maya',
      'QR PH',
      'Manual Payment',
      'Cash / Check',
    ];
    if (allowedMethods.includes(req.body?.method)) {
      payment.method = req.body.method;
    }

    if (typeof req.body?.period === 'string' && req.body.period.trim()) {
      payment.period = req.body.period.trim().slice(0, 40);
    }
    if (typeof req.body?.referenceNo === 'string' && req.body.referenceNo.trim()) {
      payment.referenceNo = req.body.referenceNo.trim().slice(0, 80);
    }

    if (typeof req.body?.amount === 'number' && Number.isFinite(req.body.amount)) {
      const nextAmt = Math.round(req.body.amount);
      if (nextAmt <= 0 || nextAmt > 500000) {
        res.status(400).json({ error: 'Payment amount must be between ₱1 and ₱500,000.' });
        return;
      }
      payment.amount = nextAmt;
    }

    const allowedStatuses: PaymentTransaction['status'][] = [
      'Paid',
      'Pending Verification',
      'Refunded',
    ];
    if (allowedStatuses.includes(req.body?.status)) {
      payment.status = req.body.status;
    }

    const prevPaidContribution = prevStatus === 'Paid' ? prevAmount : 0;
    const nextPaidContribution = payment.status === 'Paid' ? payment.amount : 0;
    const delta = nextPaidContribution - prevPaidContribution;

    if (delta !== 0) {
      db.baseCollectionsThisMonth = Math.max(0, db.baseCollectionsThisMonth + delta);
      const lastTrend = db.collectionsTrend[db.collectionsTrend.length - 1];
      if (lastTrend) {
        lastTrend.collected = Math.max(0, lastTrend.collected + delta);
      }
    }

    saveDb(db);
    res.json({
      transaction: payment,
      kpis: computeKpis(db),
      collectionsTrend: db.collectionsTrend,
    });
  });

  // Delete a Payment Transaction
  app.delete('/api/payments/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if ((db.tenant.disabledModules || []).includes('payments')) {
      res.status(403).json({
        error: 'Payments module is currently disabled by the Super Administrator.',
      });
      return;
    }
    if (
      !req.allowedModules?.includes('payments') &&
      !req.allowedModules?.includes('billing')
    ) {
      res.status(403).json({
        error: 'Access denied: your role does not permit deleting payment records.',
      });
      return;
    }

    const idx = db.payments.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }

    const [removed] = db.payments.splice(idx, 1);
    if (removed.status === 'Paid') {
      db.baseCollectionsThisMonth = Math.max(0, db.baseCollectionsThisMonth - removed.amount);
      const lastTrend = db.collectionsTrend[db.collectionsTrend.length - 1];
      if (lastTrend) {
        lastTrend.collected = Math.max(0, lastTrend.collected - removed.amount);
      }
      const resident = db.homeowners.find((h) => h.id === removed.homeownerId);
      if (resident) {
        if (removed.category === 'Monthly Dues') {
          resident.monthlyDuesBalance += removed.amount;
        } else if (removed.category === 'Construction Bond') {
          resident.bondsBalance += removed.amount;
        } else {
          resident.otherCollectionsBalance += removed.amount;
        }
      }
    }

    saveDb(db);
    res.json({
      deletedId: req.params.id,
      kpis: computeKpis(db),
      collectionsTrend: db.collectionsTrend,
    });
  });

  // Create Service Request Ticket
  app.post('/api/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if ((db.tenant.disabledModules || []).includes('tickets')) {
      res.status(403).json({
        error: 'Service Requests module is currently disabled by the Super Administrator.',
      });
      return;
    }
    const auth = req.auth!;
    if (auth.role === 'admin' && !req.allowedModules?.includes('tickets')) {
      res.status(403).json({
        error: 'Access denied: your role does not permit creating service tickets.',
      });
      return;
    }

    const targetId =
      auth.role === 'admin' && typeof req.body?.homeownerId === 'string'
        ? req.body.homeownerId
        : auth.homeownerId;

    const resident = db.homeowners.find((h) => h.id === targetId) ?? db.homeowners[0];
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = (req.body?.category || 'Road & Drainage') as TicketCategory;
    const priority = (req.body?.priority || 'Medium') as TicketPriority;

    if (!title || !description) {
      res.status(400).json({ error: 'Ticket title and description are required.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const ticket: ServiceTicket = {
      id: `SR-2025-${105 + db.tickets.length}`,
      homeownerId: resident.id,
      homeownerName: resident.name,
      unitLabel: `${resident.lot}, ${resident.block}`,
      category,
      title: title.slice(0, 140),
      description: description.slice(0, 1000),
      priority,
      status: 'Open',
      assignedStaff: 'Unassigned',
      createdAt: nowIso,
      updatedAt: nowIso,
      adminNotes: '',
    };

    db.tickets.unshift(ticket);
    saveDb(db);
    res.status(201).json({ ticket });
  });

  // Update Service Request Ticket
  app.patch('/api/tickets/:id', requireModuleAccess('tickets'), async (req, res) => {
    const db = getDb();
    const ticket = db.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Service ticket not found.' });
      return;
    }

    const allowedStatuses: TicketStatus[] = ['Open', 'In Progress', 'Resolved', 'Closed'];
    if (allowedStatuses.includes(req.body?.status)) {
      ticket.status = req.body.status;
    }
    const allowedPriorities: TicketPriority[] = ['Low', 'Medium', 'High', 'Urgent'];
    if (allowedPriorities.includes(req.body?.priority)) {
      ticket.priority = req.body.priority;
    }
    if (typeof req.body?.assignedStaff === 'string') {
      ticket.assignedStaff = req.body.assignedStaff.trim().slice(0, 100) || 'Unassigned';
    }
    if (typeof req.body?.adminNotes === 'string') {
      ticket.adminNotes = req.body.adminNotes.trim().slice(0, 500);
    }
    ticket.updatedAt = new Date().toISOString();

    saveDb(db);
    const resident = db.homeowners.find((h) => h.id === ticket.homeownerId);
    const emailNotification = await notifyTicketUpdate(db, resident, ticket);
    res.json({ ticket, emailNotification });
  });

  // Publish Announcement
  app.post('/api/announcements', requireModuleAccess('announcements'), async (req, res) => {
    const db = getDb();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const category = (req.body?.category || 'Community Update') as Announcement['category'];
    const imageCheck = sanitizeAnnouncementImageUrl(req.body?.imageUrl);

    if (!title || !summary) {
      res.status(400).json({ error: 'Announcement title and summary are required.' });
      return;
    }
    if (!imageCheck.valid) {
      res.status(400).json({
        error: 'Announcement image must be a valid PNG/JPG/WebP upload under 500 KB or HTTPS image URL.',
      });
      return;
    }

    const announcement: Announcement = {
      id: `ann-${Date.now()}`,
      title: title.slice(0, 160),
      category,
      summary: summary.slice(0, 280),
      content: (content || summary).slice(0, 2000),
      publishedAt: formatTodayDate(),
      author: `${db.tenant.hoaName} Board`,
      ...(imageCheck.value ? { imageUrl: imageCheck.value } : {}),
      pinned: Boolean(req.body?.pinned),
    };

    db.announcements.unshift(announcement);
    saveDb(db);
    const emailNotification = await notifyAnnouncementBroadcast(db, announcement);
    res.status(201).json({ announcement, emailNotification });
  });

  app.patch('/api/announcements/:id', requireModuleAccess('announcements'), (req, res) => {
    const db = getDb();
    const target = db.announcements.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    if (req.body?.imageUrl !== undefined) {
      const imageCheck = sanitizeAnnouncementImageUrl(req.body.imageUrl);
      if (!imageCheck.valid) {
        res.status(400).json({
          error: 'Announcement image must be a valid PNG/JPG/WebP upload under 500 KB or HTTPS image URL.',
        });
        return;
      }
      target.imageUrl = imageCheck.value || undefined;
    }

    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      target.title = req.body.title.trim().slice(0, 160);
    }
    const allowedAnnCategories: Announcement['category'][] = [
      'Community Update',
      'Advisory',
      'Billing Notice',
      'Event',
    ];
    if (allowedAnnCategories.includes(req.body?.category)) {
      target.category = req.body.category;
    }
    if (typeof req.body?.summary === 'string' && req.body.summary.trim()) {
      target.summary = req.body.summary.trim().slice(0, 280);
    }
    if (typeof req.body?.content === 'string' && req.body.content.trim()) {
      target.content = req.body.content.trim().slice(0, 2000);
    }
    if (typeof req.body?.pinned === 'boolean') {
      target.pinned = req.body.pinned;
    }

    saveDb(db);
    res.json({ announcement: target });
  });

  app.delete('/api/announcements/:id', requireModuleAccess('announcements'), (req, res) => {
    const db = getDb();
    const idx = db.announcements.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    db.announcements.splice(idx, 1);
    saveDb(db);
    res.json({ deletedId: req.params.id });
  });

  // Add Document to Repository
  app.post('/api/documents', requireModuleAccess('documents'), (req, res) => {
    const db = getDb();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const configuredCats =
      db.tenant.documentCategories && db.tenant.documentCategories.length > 0
        ? db.tenant.documentCategories
        : DEFAULT_DOCUMENT_CATEGORIES;
    const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const category = rawCategory || configuredCats[0];
    const fileType = (req.body?.fileType || 'PDF') as HoaDocument['fileType'];
    const contentPreview =
      typeof req.body?.contentPreview === 'string' ? req.body.contentPreview.trim() : '';

    if (!title || !description) {
      res.status(400).json({ error: 'Document title and description are required.' });
      return;
    }
    if (!configuredCats.includes(category)) {
      res.status(400).json({
        error: 'Document category must be created in System Customization settings first.',
      });
      return;
    }

    const doc: HoaDocument = {
      id: `doc-${Date.now()}`,
      title: title.slice(0, 160),
      category: category.slice(0, 60),
      fileType,
      fileSize: '640 KB',
      updatedAt: formatTodayDate(),
      description: description.slice(0, 300),
      contentPreview: (contentPreview || description).slice(0, 1500),
    };

    db.documents.unshift(doc);
    saveDb(db);
    res.status(201).json({ document: doc });
  });

  // Workforce Time In / Time Out & Payroll Deductions
  app.post('/api/workforce/:id/clock', requireModuleAccess('workforce'), (req, res) => {
    const db = getDb();
    const emp = db.workforce.find((w) => w.id === req.params.id);
    if (!emp) {
      res.status(404).json({ error: 'Employee record not found.' });
      return;
    }

    if (emp.attendanceStatus === 'On Duty') {
      emp.timeOut = formatNowTime();
      emp.attendanceStatus = 'Timed Out';
    } else {
      emp.timeIn = formatNowTime();
      emp.timeOut = null;
      emp.attendanceStatus = 'On Duty';
      emp.daysWorked += 1;
      emp.netPay = Math.max(0, emp.daysWorked * emp.dailyRate - emp.cashAdvanceDeduction);
    }

    saveDb(db);
    res.json({ employee: emp });
  });

  app.patch('/api/workforce/:id', requireModuleAccess('workforce'), (req, res) => {
    const db = getDb();
    const emp = db.workforce.find((w) => w.id === req.params.id);
    if (!emp) {
      res.status(404).json({ error: 'Employee record not found.' });
      return;
    }

    if (typeof req.body?.cashAdvanceDeduction === 'number' && req.body.cashAdvanceDeduction >= 0) {
      emp.cashAdvanceDeduction = Math.round(req.body.cashAdvanceDeduction);
    }
    if (typeof req.body?.daysWorked === 'number' && req.body.daysWorked >= 0) {
      emp.daysWorked = Math.round(req.body.daysWorked);
    }
    if (typeof req.body?.dailyRate === 'number' && req.body.dailyRate >= 0) {
      emp.dailyRate = Math.round(req.body.dailyRate);
    }

    emp.netPay = Math.max(0, emp.daysWorked * emp.dailyRate - emp.cashAdvanceDeduction);
    saveDb(db);
    res.json({ employee: emp });
  });

  // Tenant-Aware AI Assistant
  app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      if ((db.tenant.disabledModules || []).includes('ai')) {
        res.status(403).json({
          error: 'AI Assistant module is currently disabled by the Super Administrator.',
        });
        return;
      }
      const auth = req.auth!;
      if (auth.role === 'admin' && !req.allowedModules?.includes('ai')) {
        res.status(403).json({ error: 'Access denied: your role does not permit AI Assistant.' });
        return;
      }

      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const history = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!question) {
        res.status(400).json({ error: 'Please enter a question for the HOA AI Assistant.' });
        return;
      }

      const answer = await generateTenantAiResponse({
        db,
        role: auth.role,
        homeownerId: auth.homeownerId,
        question: question.slice(0, 1000),
        history,
      });

      res.json({ answer });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI service error.';
      console.error('AI chat error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HOAhub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
