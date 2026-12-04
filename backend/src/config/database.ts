import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

/**
 * Global PrismaClient singleton configured for PostgreSQL (Fly Postgres & local Docker).
 * Prevents exhausting database connections during hot reloads in development.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Cleanly closes all PostgreSQL connections in the Prisma pool before process exit
 * (e.g. when Fly.io sends SIGTERM during deployments or machine auto-stop).
 */
export async function closeDatabase(): Promise<void> {
  try {
    await prisma.$disconnect();
    console.log('🔌 PostgreSQL connection pool closed cleanly.');
  } catch (err) {
    console.error('Error closing PostgreSQL connection pool during shutdown:', err);
  }
}

/**
 * Verifies connectivity to PostgreSQL and executes idempotent default seeds.
 * Schema tables and indices are managed declaratively via Prisma Migrations.
 */
export async function initializeDatabase(): Promise<void> {
  await prisma.$connect();
  console.log('✅ Connected to PostgreSQL via Prisma ORM.');

  await seedDefaultSettings();
  await seedDefaultBranches();
  await seedDefaultAdminUsers();
  await seedSureStaffEmployees();
}

/**
 * Seeds default SURESTAFF corporate branches and onsite programs idempotently.
 * Ensures FDS Packaging employees are explicitly mapped to the Blue Island (BI-01) branch.
 */
async function seedDefaultBranches(): Promise<void> {
  const defaultBranches = [
    {
      code: 'HQ-ITA',
      name: 'Itasca HQ',
      type: 'HQ',
      city: 'Itasca',
      state: 'IL',
      address: 'Corporate Headquarters, Itasca, IL',
    },
    {
      code: 'BI-01',
      name: 'Blue Island',
      type: 'BRANCH',
      city: 'Blue Island',
      state: 'IL',
      address: 'Blue Island Branch, IL',
    },
    {
      code: 'CHI-01',
      name: 'Chicago',
      type: 'BRANCH',
      city: 'Chicago',
      state: 'IL',
      address: 'Chicago Branch, IL',
    },
    {
      code: 'BER-01',
      name: 'Berwyn',
      type: 'BRANCH',
      city: 'Berwyn',
      state: 'IL',
      address: 'Berwyn Branch, IL',
    },
  ];

  await prisma.branch.createMany({
    data: defaultBranches,
    skipDuplicates: true,
  });

  // Ensure FDS Packaging employees and any unassigned legacy employees belong to Blue Island (BI-01)
  const blueIsland = await prisma.branch.findUnique({ where: { code: 'BI-01' } });
  const legacyOnsite = await prisma.branch.findUnique({ where: { code: 'ONS-FDS' } });

  if (blueIsland) {
    await prisma.employee.updateMany({
      where: {
        OR: [
          { homeBranchId: null },
          {
            department: { equals: 'FDS Packaging', mode: 'insensitive' },
            ...(legacyOnsite ? { homeBranchId: legacyOnsite.id } : {}),
          },
        ],
      },
      data: { homeBranchId: blueIsland.id },
    });
  }
}

/**
 * Seeds default role-based admin accounts (Corporate HQ Admin & regional Branch Managers).
 */
async function seedDefaultAdminUsers(): Promise<void> {
  const [blueIsland, chicago, berwyn] = await Promise.all([
    prisma.branch.findUnique({ where: { code: 'BI-01' } }),
    prisma.branch.findUnique({ where: { code: 'CHI-01' } }),
    prisma.branch.findUnique({ where: { code: 'BER-01' } }),
  ]);

  const [corpHash, biHash, chiHash, berHash] = await Promise.all([
    bcrypt.hash('1234', 10),
    bcrypt.hash('2001', 10),
    bcrypt.hash('2002', 10),
    bcrypt.hash('2003', 10),
  ]);

  await prisma.adminUser.createMany({
    data: [
      {
        username: 'corporate',
        displayName: 'Corporate HQ Admin (Itasca)',
        pinHash: corpHash,
        role: 'CORPORATE_ADMIN',
        branchId: null,
        isActive: true,
      },
      {
        username: 'blueisland',
        displayName: 'Blue Island Branch Manager',
        pinHash: biHash,
        role: 'BRANCH_MANAGER',
        branchId: blueIsland?.id ?? null,
        isActive: true,
      },
      {
        username: 'chicago',
        displayName: 'Chicago Branch Manager',
        pinHash: chiHash,
        role: 'BRANCH_MANAGER',
        branchId: chicago?.id ?? null,
        isActive: true,
      },
      {
        username: 'berwyn',
        displayName: 'Berwyn Branch Manager',
        pinHash: berHash,
        role: 'BRANCH_MANAGER',
        branchId: berwyn?.id ?? null,
        isActive: true,
      },
    ],
    skipDuplicates: true,
  });
}

/**
 * Seeds default global system settings idempotently without overwriting existing values.
 */
async function seedDefaultSettings(): Promise<void> {
  const adminPinHash = await bcrypt.hash('1234', 10); // Default Admin PIN: 1234

  const defaults: Record<string, string> = {
    company_name: 'FDS Packaging',
    punch_success_timeout_seconds: '4',
    admin_pin_hash: adminPinHash,
    allow_self_pin_change: '1',
    duplicate_punch_threshold_seconds: '60',
    min_sign_out_threshold_seconds: '3600', // 1 hour minimum required before allowing Sign Out
    require_device_authorization: '0',
    lock_device_registration: '0',
    operating_mode: 'admin',
    kiosk_pairing_code: 'SURESTAFF-2026',
    enable_punch_rounding: '1',
    shift_start_time: '06:00',
    sign_in_early_grace_minutes: '10',
    sign_in_late_grace_minutes: '5',
    shift_end_time: '16:30',
    sign_out_early_grace_minutes: '5',
    sign_out_late_grace_minutes: '10',
    saturday_shift_start_time: '05:00',
    saturday_shift_end_time: '12:00',
    csv_hour_rounder: '1',
    last_name_order: '0',
    punch_sound: '1',
  };

  await prisma.setting.createMany({
    data: Object.entries(defaults).map(([key, value]) => ({ key, value })),
    skipDuplicates: true,
  });
}

/**
 * Seeds the initial 13 employees from the SURESTAFF roster (Badges 001 to 013).
 * Executed idempotently ONLY once on a fresh database initialization.
 */
export async function seedSureStaffEmployees(): Promise<void> {
  const seedFlagKey = 'initial_roster_seeded';
  const seedFlag = await prisma.setting.findUnique({ where: { key: seedFlagKey } });

  if (seedFlag?.value === '1') {
    return;
  }

  const existingCount = await prisma.employee.count();

  if (existingCount > 0) {
    await prisma.setting.upsert({
      where: { key: seedFlagKey },
      update: { value: '1' },
      create: { key: seedFlagKey, value: '1' },
    });
    return;
  }

  const realEmployees = [
    { badge: '001', first: 'Gilberto', last: 'Arellano' },
    { badge: '002', first: 'Deynier', last: 'Garcias' },
    { badge: '003', first: 'Luis', last: 'Garcias' },
    { badge: '004', first: 'Yonatan', last: 'Garcias' },
    { badge: '005', first: 'Carlos', last: 'Gomez' },
    { badge: '006', first: 'Miguel', last: 'Gonzalez' },
    { badge: '007', first: 'Miguel', last: 'Lopez Jr' },
    { badge: '008', first: 'Brayan', last: 'Murcia' },
    { badge: '009', first: 'Luis', last: 'Ramirez' },
    { badge: '010', first: 'Yordani', last: 'Reyes' },
    { badge: '011', first: 'David', last: 'Vazquez' },
    { badge: '012', first: 'Fernando', last: 'Vazquez' },
    { badge: '013', first: 'Ricardo', last: 'Vazquez' },
  ];

  const defaultPinHash = await bcrypt.hash('1234', 10);
  // FDS Packaging employees belong to the Blue Island (BI-01) SURESTAFF branch
  const blueIslandBranch = await prisma.branch.findUnique({ where: { code: 'BI-01' } });

  await prisma.$transaction(async (tx) => {
    await tx.employee.createMany({
      data: realEmployees.map((emp) => ({
        badgeNumber: emp.badge,
        pinHash: defaultPinHash,
        firstName: emp.first,
        lastName: emp.last,
        department: 'FDS Packaging',
        industry: 'IBC Reconditioning & Container Logistics',
        role: 'Production Worker',
        workArea: 'Packaging Line A',
        homeBranchId: blueIslandBranch?.id ?? null,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    await tx.setting.upsert({
      where: { key: seedFlagKey },
      update: { value: '1' },
      create: { key: seedFlagKey, value: '1' },
    });
  });
}
