import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Operational work areas tailored for Fiber Drums (FDS Packaging) at Blue Island (BI-01).
 */
const FDS_WORK_AREAS = [
  'Packaging Line A',
  'Packaging Line B',
  'IBC Reconditioning',
  'Shipping & Receiving',
  'Quality Control',
  'Warehouse & Staging',
];

/**
 * Operational work areas tailored for general industrial, logistics, and manufacturing clients.
 */
const GENERAL_WORK_AREAS = [
  'Assembly Line 1',
  'Assembly Line 2',
  'Warehouse & Forklift',
  'Shipping & Receiving',
  'Quality Inspection',
  'Packaging & Palletizing',
  'Machine Operations',
  'Material Handling',
  'Production Floor',
];

/**
 * Picks a random element from a non-empty array.
 */
function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Determines whether an employee belongs to Fiber Drums / FDS Packaging.
 */
function isFiberDrumsEmployee(department: string, badgeNumber: string): boolean {
  const dept = (department || '').toLowerCase();
  if (dept.includes('fds') || dept.includes('fiber drum')) {
    return true;
  }
  // Badges 001–013 are the original FDS Packaging roster
  const numericBadge = parseInt(badgeNumber, 10);
  return !isNaN(numericBadge) && numericBadge >= 1 && numericBadge <= 13 && badgeNumber.length <= 3;
}

/**
 * Distributes employees across SURESTAFF branches and work areas:
 * - Fiber Drums (FDS Packaging) employees stay strictly in Blue Island (BI-01).
 * - All other employees are randomly distributed across the remaining active branches
 *   (e.g., Chicago CHI-01, Berwyn BER-01, Itasca HQ) and realistic operational work areas.
 * - Backfills existing punches with the employee's branch/area snapshot so Timecards & Analytics
 *   display multi-branch data immediately.
 */
async function main(): Promise<void> {
  const branches = await prisma.branch.findMany({ where: { isActive: true } });
  const blueIsland = branches.find((b) => b.code === 'BI-01');

  if (!blueIsland) {
    throw new Error('Blue Island branch (BI-01) not found. Start the backend once to seed default branches.');
  }

  // Non-Blue-Island branches for distributing all non-FDS employees
  const otherBranches = branches.filter((b) => b.id !== blueIsland.id);
  if (otherBranches.length === 0) {
    throw new Error('No other active branches found to distribute non-FDS employees.');
  }

  // Weight regional branches (Chicago & Berwyn) higher than Corporate HQ for realistic staffing distribution
  const weightedOtherBranches = otherBranches.flatMap((b) => {
    if (b.type === 'HQ') return [b]; // ~1 weight
    return [b, b, b]; // ~3x weight for operational branches (Chicago, Berwyn, etc.)
  });

  const employees = await prisma.employee.findMany({
    select: {
      id: true,
      badgeNumber: true,
      department: true,
      homeBranchId: true,
      workArea: true,
    },
  });

  let fdsCount = 0;
  let otherCount = 0;
  const branchSummary: Record<string, number> = {};

  for (const emp of employees) {
    const isFds = isFiberDrumsEmployee(emp.department, emp.badgeNumber);

    const targetBranch = isFds ? blueIsland : pickRandom(weightedOtherBranches);
    const targetWorkArea = isFds ? pickRandom(FDS_WORK_AREAS) : pickRandom(GENERAL_WORK_AREAS);

    await prisma.employee.update({
      where: { id: emp.id },
      data: {
        homeBranchId: targetBranch.id,
        workArea: targetWorkArea,
      },
    });

    // Keep existing historical punches synchronized with the assigned branch/area for demo consistency
    await prisma.punch.updateMany({
      where: { employeeId: emp.id },
      data: {
        branchId: targetBranch.id,
        workArea: targetWorkArea,
      },
    });

    const label = `${targetBranch.code} (${targetBranch.name})`;
    branchSummary[label] = (branchSummary[label] || 0) + 1;

    if (isFds) fdsCount++;
    else otherCount++;
  }

  console.log('✅ Branch & Work Area distribution completed:');
  console.log(`   - Fiber Drums (FDS Packaging) kept in BI-01 Blue Island: ${fdsCount}`);
  console.log(`   - Other employees randomly distributed across branches:  ${otherCount}`);
  console.log('   - Breakdown by Branch:');
  for (const [label, count] of Object.entries(branchSummary).sort((a, b) => b[1] - a[1])) {
    console.log(`       • ${label}: ${count} employees`);
  }
}

main()
  .catch((err) => {
    console.error('❌ Distribution failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
