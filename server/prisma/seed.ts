import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const PERMISSIONS = [
  'dashboard.view',
  'users.view',
  'users.manage',
  'roles.view',
  'roles.manage',
  'settings.view',
  'settings.manage',
  'properties.view',
  'properties.manage',
  'residents.view',
  'residents.manage',
  'billing.view',
  'billing.manage',
  'billing.settings',
  'billing.reports',
  'billing.generate',
  'billing.adjustments',
  'payments.view',
  'payments.manage',
  'expenses.view',
  'expenses.manage',
  'violations.view',
  'violations.manage',
  'maintenance.view',
  'maintenance.manage',
  'amenities.view',
  'amenities.manage',
  'reservations.manage',
  'documents.view',
  'documents.manage',
  'announcements.view',
  'announcements.manage',
  'meetings.view',
  'meetings.manage',
  'reports.view',
] as const;

async function main() {
  console.log('Seeding roles...');
  const adminRole = await prisma.role.upsert({
    where: { name: 'Administrator' },
    update: { permissions: ['*'], isSystem: true },
    create: {
      name: 'Administrator',
      description: 'Full access to every module and setting.',
      permissions: ['*'],
      isSystem: true,
    },
  });

  const boardRole = await prisma.role.upsert({
    where: { name: 'Board Member' },
    update: {
      permissions: PERMISSIONS.filter(
        (p) => p.endsWith('.view') || p.startsWith('announcements') || p.startsWith('meetings'),
      ),
      isSystem: true,
    },
    create: {
      name: 'Board Member',
      description: 'Read access across modules plus announcements and meetings management.',
      permissions: PERMISSIONS.filter(
        (p) => p.endsWith('.view') || p.startsWith('announcements') || p.startsWith('meetings'),
      ),
      isSystem: true,
    },
  });

  const staffPermissions = PERMISSIONS.filter(
    (p) =>
      !p.startsWith('users') &&
      !p.startsWith('roles') &&
      !p.startsWith('settings') &&
      !p.startsWith('reports') &&
      p !== 'amenities.manage',
  );
  const staffRole = await prisma.role.upsert({
    where: { name: 'Staff' },
    update: {
      permissions: staffPermissions.concat(['reservations.manage']),
      isSystem: true,
    },
    create: {
      name: 'Staff',
      description:
        'Day-to-day operations: residents, billing, maintenance and reservations. Cannot configure amenities.',
      permissions: staffPermissions.concat(['reservations.manage']),
      isSystem: true,
    },
  });

  const homeownerRole = await prisma.role.upsert({
    where: { name: 'Homeowner' },
    update: {
      permissions: [
        'dashboard.view',
        'billing.view',
        'payments.view',
        'violations.view',
        'maintenance.view',
        'amenities.view',
        'documents.view',
        'announcements.view',
        'meetings.view',
        'ai.view',
      ],
      isSystem: true,
    },
    create: {
      name: 'Homeowner',
      description: 'Self-service access for residents.',
      permissions: [
        'dashboard.view',
        'billing.view',
        'payments.view',
        'violations.view',
        'maintenance.view',
        'amenities.view',
        'documents.view',
        'announcements.view',
        'meetings.view',
        'ai.view',
      ],
      isSystem: true,
    },
  });

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@hoa.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { roleId: adminRole.id },
    create: {
      email: adminEmail,
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      roleId: adminRole.id,
      status: 'ACTIVE',
    },
  });

  console.log('Seeding settings...');
  const settings: Array<{ key: string; value: string; group: string }> = [
    { key: 'organizationName', value: 'Sunrise Village Homeowners Association', group: 'general' },
    { key: 'organizationAddress', value: '123 Sunrise Avenue, Barangay San Isidro', group: 'general' },
    { key: 'contactEmail', value: 'office@sunrisevillage.local', group: 'general' },
    { key: 'contactPhone', value: '+63 917 555 0102', group: 'general' },
    { key: 'timezone', value: 'Asia/Manila', group: 'general' },
    { key: 'dateFormat', value: 'MM/DD/YYYY', group: 'general' },
    { key: 'currency', value: 'PHP', group: 'billing' },
    { key: 'currencySymbol', value: '₱', group: 'customization' },
    { key: 'fiscalYearStart', value: '01-01', group: 'billing' },
    { key: 'monthlyDues', value: '1500', group: 'billing' },
    { key: 'lateFeePercent', value: '5', group: 'billing' },
    { key: 'gracePeriodDays', value: '10', group: 'billing' },

    // System customization
    { key: 'hoaName', value: 'Sunrise Village HOA', group: 'customization' },
    { key: 'subdivisionName', value: 'Sunrise Village Subdivision', group: 'customization' },
    { key: 'brandName', value: 'HOAhub', group: 'customization' },
    { key: 'brandSubtitle', value: 'Community Manager', group: 'customization' },
    { key: 'monthlyDuesAmount', value: '1500', group: 'customization' },
    { key: 'accentTheme', value: 'teal', group: 'customization' },
    { key: 'primaryColor', value: '#0f766e', group: 'customization' },
    { key: 'sidebarColor', value: '#0f172a', group: 'customization' },
    { key: 'accentColor', value: '#14b8a6', group: 'customization' },
    { key: 'logoPreset', value: 'shield_house', group: 'customization' },
    { key: 'logoImage', value: '', group: 'customization' },
    { key: 'officeAddress', value: '123 Sunrise Avenue, Barangay San Isidro', group: 'customization' },
    { key: 'gcashMerchantNumber', value: '0917 555 0102', group: 'customization' },
    { key: 'gcashMerchantName', value: 'Sunrise Village HOA', group: 'customization' },
    { key: 'mayaMerchantNumber', value: '0917 555 0103', group: 'customization' },
    { key: 'qrPhMerchantId', value: 'SUNRISE-HOA-QRPH', group: 'customization' },
    { key: 'documentCategories', value: 'Bylaws & Deed Restrictions,Board Resolutions,Financial Audits,Resident Forms', group: 'customization' },
    { key: 'loginHeroImage', value: '/login-hero.jpg', group: 'customization' },

    // SMTP & email alerts
    { key: 'smtpEnabled', value: 'false', group: 'smtp' },
    { key: 'smtpHost', value: '', group: 'smtp' },
    { key: 'smtpPort', value: '587', group: 'smtp' },
    { key: 'smtpSecure', value: 'false', group: 'smtp' },
    { key: 'smtpUsername', value: '', group: 'smtp' },
    { key: 'smtpPassword', value: '', group: 'smtp' },
    { key: 'smtpFromName', value: 'Sunrise Village HOA', group: 'smtp' },
    { key: 'smtpFromEmail', value: 'office@sunrisevillage.local', group: 'smtp' },
    { key: 'autoNotifyPayments', value: 'true', group: 'smtp' },
    { key: 'autoNotifyAnnouncements', value: 'true', group: 'smtp' },
    { key: 'autoNotifyTickets', value: 'true', group: 'smtp' },
  ];
  for (const s of settings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value, group: s.group },
      create: s,
    });
  }

  console.log('Seeding demo properties & residents...');
  const propertiesData = [
    { code: 'A-101', block: 'A', lot: '1', address: '1 Sunrise Lane', type: 'HOUSE' },
    { code: 'A-102', block: 'A', lot: '2', address: '3 Sunrise Lane', type: 'HOUSE' },
    { code: 'B-201', block: 'B', lot: '1', address: '10 Orchid Court', type: 'TOWNHOUSE' },
    { code: 'B-202', block: 'B', lot: '2', address: '12 Orchid Court', type: 'TOWNHOUSE' },
  ];
  for (const p of propertiesData) {
    await prisma.property.upsert({ where: { code: p.code }, update: p, create: p });
  }

  const residentsData = [
    { firstName: 'Maria', lastName: 'Santos', email: 'maria@example.com', propertyCode: 'A-101', type: 'OWNER' },
    { firstName: 'James', lastName: 'Carter', email: 'james@example.com', propertyCode: 'A-102', type: 'OWNER' },
    { firstName: 'Aisha', lastName: 'Rahman', email: 'aisha@example.com', propertyCode: 'B-201', type: 'TENANT' },
    { firstName: 'Daniel', lastName: 'Reyes', email: 'daniel@example.com', propertyCode: 'B-202', type: 'OWNER' },
  ];
  for (const r of residentsData) {
    const property = await prisma.property.findUnique({ where: { code: r.propertyCode } });
    if (!property) continue;
    let resident = await prisma.resident.findFirst({
      where: { firstName: r.firstName, lastName: r.lastName, propertyId: property.id },
    });
    if (!resident) {
      resident = await prisma.resident.create({
        data: {
          firstName: r.firstName,
          lastName: r.lastName,
          email: r.email,
          type: r.type,
          propertyId: property.id,
        },
      });
    }
    await prisma.homeownerProperty.upsert({
      where: {
        residentId_propertyId: { residentId: resident.id, propertyId: property.id },
      },
      update: { assignmentStatus: 'ACTIVE' },
      create: { residentId: resident.id, propertyId: property.id },
    });
  }

  console.log('Seeding amenities...');
  for (const a of [
    { name: 'Clubhouse', description: 'Main community hall', capacity: 100, fee: 75 },
    { name: 'Swimming Pool', description: 'Outdoor pool and lounge', capacity: 40, fee: 0 },
    { name: 'Basketball Court', description: 'Full-size outdoor court', capacity: 20, fee: 0 },
    { name: 'Function Room', description: 'Small meeting/party room', capacity: 30, fee: 50 },
  ]) {
    await prisma.amenity.upsert({ where: { name: a.name }, update: a, create: a });
  }

  console.log('Seeding workforce...');
  for (const w of [
    { employeeName: 'Ramon Dela Cruz', role: 'Head Security Guard', shift: '6AM – 2PM', attendanceStatus: 'ON_DUTY', daysWorked: 12, dailyRate: 750, cashAdvanceDeduction: 500 },
    { employeeName: 'Lito Manalo', role: 'Roving Guard', shift: '2PM – 10PM', attendanceStatus: 'ON_DUTY', daysWorked: 12, dailyRate: 700, cashAdvanceDeduction: 0 },
    { employeeName: 'Ben Ocampo', role: 'Maintenance Lead', shift: '8AM – 5PM', attendanceStatus: 'TIMED_OUT', daysWorked: 11, dailyRate: 800, cashAdvanceDeduction: 1000 },
    { employeeName: 'Nena Villar', role: 'Groundskeeper', shift: '7AM – 4PM', attendanceStatus: 'ON_DUTY', daysWorked: 12, dailyRate: 650, cashAdvanceDeduction: 0 },
    { employeeName: 'Grace Lim', role: 'Admin Clerk', shift: '9AM – 6PM', attendanceStatus: 'OFF', daysWorked: 10, dailyRate: 700, cashAdvanceDeduction: 0 },
  ]) {
    const existing = await prisma.workforceRecord.findFirst({ where: { employeeName: w.employeeName } });
    if (!existing) {
      await prisma.workforceRecord.create({
        data: { ...w, netPay: w.daysWorked * w.dailyRate - w.cashAdvanceDeduction },
      });
    }
  }

  console.log('Seeding demo billing...');
  const now = new Date();
  const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const dueDate = new Date(now.getFullYear(), now.getMonth(), 10);
  const paidAt = new Date(now.getFullYear(), now.getMonth(), 5);

  let assessment = await prisma.assessment.findFirst({
    where: { title: 'Monthly Dues', period },
  });
  if (!assessment) {
    assessment = await prisma.assessment.create({
      data: {
        title: 'Monthly Dues',
        description: 'Recurring monthly association dues.',
        amount: 1500,
        dueDate,
        period,
        status: 'ACTIVE',
      },
    });
  }

  const allProperties = await prisma.property.findMany({ orderBy: { code: 'asc' } });
  for (let index = 0; index < allProperties.length; index += 1) {
    const property = allProperties[index];
    const number = `INV-${period.replace('-', '')}-${property.code.replace('-', '')}`;
    let invoice = await prisma.invoice.findUnique({ where: { number } });
    if (!invoice) {
      const paid = index < 2 ? 1500 : index === 2 ? 750 : 0;
      invoice = await prisma.invoice.create({
        data: {
          number,
          propertyId: property.id,
          assessmentId: assessment.id,
          amount: 1500,
          balance: 1500 - paid,
          dueDate,
          status: paid === 1500 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID',
        },
      });
      if (paid > 0) {
        await prisma.payment.create({
          data: {
            orNumber: `OR-${period.replace('-', '')}-${String(index + 1).padStart(3, '0')}`,
            invoiceId: invoice.id,
            amount: paid,
            category: 'Monthly Dues',
            period,
            method: index === 0 ? 'GCash' : 'Cash / Check',
            reference: index === 0 ? 'GC-2026-0001' : null,
            paidAt,
            status: 'COMPLETED',
          },
        });
      }
    }
  }

  for (const expense of [
    { category: 'Security', vendor: 'SecureGuard Services', amount: 45000 },
    { category: 'Landscaping', vendor: 'GreenScape Co.', amount: 12000 },
    { category: 'Utilities', vendor: 'Meralco', amount: 18500 },
    { category: 'Maintenance', vendor: 'AquaFix Plumbing', amount: 6200 },
  ]) {
    const existing = await prisma.expense.findFirst({
      where: { vendor: expense.vendor, category: expense.category },
    });
    if (!existing) {
      await prisma.expense.create({
        data: {
          ...expense,
          date: new Date(now.getFullYear(), now.getMonth(), 15),
          description: 'Seeded operating expense',
          status: 'PAID',
        },
      });
    }
  }

  const announcement = await prisma.announcement.findFirst({
    where: { title: 'Monthly dues reminder' },
  });
  if (!announcement) {
    await prisma.announcement.create({
      data: {
        title: 'Monthly dues reminder',
        summary: 'Please settle your monthly dues before the 10th.',
        body: 'Friendly reminder that monthly association dues are due on the 10th of every month. Payments can be made via GCash, Maya, QR PH, or at the admin office.',
        category: 'Billing Notice',
        audience: 'ALL',
        status: 'PUBLISHED',
        pinned: true,
        publishedAt: now,
      },
    });
  }

  console.log('Seed complete.');
  console.log(`Admin login: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
