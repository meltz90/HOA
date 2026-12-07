import { prisma } from './prisma.js';

export interface NotifyOptions {
  audience?: string;
  residentIds?: string[];
  properties?: string;
}

interface AnnouncementInput {
  id: string;
  title: string;
  audience: string;
}

interface EligibleHomeowner {
  residentId: string;
  userId: string;
  type: string;
}

/**
 * Active homeowner accounts that can receive in-app notifications.
 * Only users with an active account, the Homeowner role and a linked
 * resident profile are eligible.
 */
async function eligibleHomeowners(announcementAudience: string): Promise<EligibleHomeowner[]> {
  const residents = await prisma.resident.findMany({
    where: {
      status: 'ACTIVE',
      user: { is: { status: 'ACTIVE', role: { name: 'Homeowner' } } },
    },
    select: {
      id: true,
      type: true,
      user: { select: { id: true } },
    },
  });

  return residents
    .filter((resident) => resident.user)
    .filter((resident) => {
      if (announcementAudience === 'OWNERS') return resident.type === 'OWNER';
      if (announcementAudience === 'TENANTS') return resident.type === 'TENANT';
      return true;
    })
    .map((resident) => ({
      residentId: resident.id,
      userId: resident.user!.id,
      type: resident.type,
    }));
}

/** Parses "1-5, 2-10" into block/lot pairs. */
export function parsePropertyPairs(value: string): Array<{ block: string; lot: string }> {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [block, lot] = part.split(/[-/]/).map((piece) => piece.trim());
      return block && lot ? { block, lot } : null;
    })
    .filter((pair): pair is { block: string; lot: string } => pair !== null);
}

async function resolveRecipients(
  announcement: AnnouncementInput,
  options: NotifyOptions,
): Promise<EligibleHomeowner[]> {
  let recipients = await eligibleHomeowners(announcement.audience);
  const audience = options.audience ?? 'ALL';

  if (audience === 'SELECTED_HOMEOWNERS') {
    const selected = new Set(options.residentIds ?? []);
    recipients = recipients.filter((row) => selected.has(row.residentId));
  } else if (audience === 'SELECTED_PROPERTIES') {
    const pairs = parsePropertyPairs(options.properties ?? '');
    if (pairs.length === 0) return [];
    const properties = await prisma.property.findMany({
      where: { OR: pairs.map((pair) => ({ block: pair.block, lot: pair.lot })) },
      select: { id: true },
    });
    const propertyIds = properties.map((property) => property.id);
    const [assignments, primary] = await Promise.all([
      prisma.homeownerProperty.findMany({
        where: { propertyId: { in: propertyIds }, assignmentStatus: 'ACTIVE' },
        select: { residentId: true },
      }),
      prisma.resident.findMany({
        where: { propertyId: { in: propertyIds } },
        select: { id: true },
      }),
    ]);
    const allowed = new Set([
      ...assignments.map((row) => row.residentId),
      ...primary.map((row) => row.id),
    ]);
    recipients = recipients.filter((row) => allowed.has(row.residentId));
  }

  return recipients;
}

export interface NotifyResult {
  targeted: number;
  generated: number;
  status: 'SENT' | 'FAILED';
  error: string | null;
}

/**
 * Creates one in-app notification per eligible homeowner. The unique
 * (userId, announcementId) constraint makes republishing idempotent.
 * A delivery log records the outcome for administrators.
 */
export async function notifyAnnouncement(
  announcement: AnnouncementInput,
  options: NotifyOptions = {},
): Promise<NotifyResult> {
  const recipients = await resolveRecipients(announcement, options);
  let generated = 0;
  let status: 'SENT' | 'FAILED' = 'SENT';
  let error: string | null = null;

  try {
    if (recipients.length > 0) {
      const result = await prisma.notification.createMany({
        data: recipients.map((recipient) => ({
          userId: recipient.userId,
          homeownerId: recipient.residentId,
          announcementId: announcement.id,
          title: 'New Announcement Published',
          message: announcement.title,
          notificationType: 'ANNOUNCEMENT',
        })),
        skipDuplicates: true,
      });
      generated = result.count;
    }
  } catch (err) {
    status = 'FAILED';
    error = err instanceof Error ? err.message : 'Unable to generate notifications';
  }

  await prisma.notificationDeliveryLog
    .create({
      data: {
        announcementId: announcement.id,
        announcementTitle: announcement.title,
        channel: 'IN_APP',
        status,
        targeted: recipients.length,
        generated,
        error,
      },
    })
    .catch(() => {});

  return { targeted: recipients.length, generated, status, error };
}
