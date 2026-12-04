import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface ClientCompanySpec {
  name: string;
  industry: string;
  targetCount: number;
  roles: string[];
  baseRate: number;
}

const CLIENT_COMPANIES: ClientCompanySpec[] = [
  {
    name: 'Midwest Industrial Manufacturing',
    industry: 'Manufacturing',
    targetCount: 84,
    roles: ['CNC Machinist', 'Machine Operator', 'Assembly Technician', 'Quality Inspector', 'Line Lead'],
    baseRate: 21.5,
  },
  {
    name: 'Blue Island Distribution',
    industry: 'Warehousing & Distribution',
    targetCount: 83,
    roles: ['Forklift Operator', 'Warehouse Associate', 'Order Selector', 'Inventory Clerk', 'Reach Truck Operator'],
    baseRate: 19.75,
  },
  {
    name: 'Precision Metal Works',
    industry: 'Metal Fabrication',
    targetCount: 83,
    roles: ['MIG Welder', 'Sheet Metal Fabricator', 'Press Brake Operator', 'Grinder / Finisher', 'CNC Laser Operator'],
    baseRate: 23.0,
  },
  {
    name: 'Chicago Packaging Solutions',
    industry: 'Packaging & Production',
    targetCount: 83,
    roles: ['Packaging Line Operator', 'Production Worker', 'Palletizer Operator', 'Quality Control Tech', 'Machine Feeder'],
    baseRate: 18.75,
  },
  {
    name: 'Southland Logistics Group',
    industry: 'Logistics & Distribution',
    targetCount: 84,
    roles: ['Shipping & Receiving Clerk', 'Dock Coordinator', 'Material Handler', 'Freight Loader', 'Dispatch Assistant'],
    baseRate: 20.25,
  },
  {
    name: 'FDS Packaging',
    industry: 'IBC Reconditioning & Container Logistics',
    targetCount: 83,
    roles: ['IBC Reconditioner', 'Production Worker', 'Container Inspector', 'Drum Line Operator', 'Wash Bay Specialist'],
    baseRate: 20.5,
  },
];

// Diverse pool of first names across genders and cultural backgrounds
const FIRST_NAMES = [
  'Carlos', 'Maria', 'James', 'Aaliyah', 'Wei', 'Priya', 'Omar', 'Katarzyna', 'Mateo', 'Sofia',
  'Marcus', 'Elena', 'Kenji', 'Ananya', 'Tariq', 'Natalia', 'Diego', 'Camila', 'Darius', 'Chloe',
  'Hao', 'Deepa', 'Hassan', 'Olena', 'Javier', 'Valeria', 'DeShawn', 'Hannah', 'Min-Jun', 'Kavita',
  'Youssef', 'Agnieszka', 'Andres', 'Lucia', 'Tyrone', 'Grace', 'Jin', 'Neha', 'Samir', 'Milena',
  'Roberto', 'Isabella', 'Malik', 'Emily', 'Taro', 'Rohan', 'Layla', 'Piotr', 'Eduardo', 'Gabriela',
  'Keisha', 'Noah', 'Mei', 'Vikram', 'Fatima', 'Tomasz', 'Hector', 'Daniela', 'Andre', 'Lauren',
  'Yuki', 'Aarav', 'Karim', 'Ivana', 'Raul', 'Adriana', 'Terrell', 'Madison', 'Bo', 'Sunita',
  'Nadia', 'Marek', 'Sergio', 'paula', 'Jamal', 'Rachel', 'Haruto', 'Meera', 'Zaid', 'Monika',
  'Arturo', 'Carmen', 'Isaiah', 'Olivia', 'Chen', 'Sandeep', 'Amina', 'Lukasz', 'Victor', 'Rosa',
  'Derrick', 'Samantha', 'Seojun', 'Pooja', 'Bilal', 'Tatiana', 'Oscar', 'Diana', 'Kendrick', 'Megan',
].map((n) => n.charAt(0).toUpperCase() + n.slice(1));

// Diverse pool of surnames across cultural backgrounds
const LAST_NAMES = [
  'Mendoza', 'Gonzalez', 'Carter', 'Washington', 'Chen', 'Patel', 'Al-Mansoor', 'Kowalski', 'Rivera', 'Castillo',
  'Brooks', 'Novak', 'Takahashi', 'Sharma', 'Haddad', 'Shevchenko', 'Morales', 'Torres', 'Jackson', 'Miller',
  'Lin', 'Nair', 'Farouk', 'Zielinski', 'Ortiz', 'Flores', 'Robinson', 'Anderson', 'Kim', 'Desai',
  'Mansour', 'Wisniewski', 'Rojas', 'Vargas', 'Harris', 'Walker', 'Sato', 'Gupta', 'Nassar', 'Petrov',
  'Delgado', 'Herrera', 'Coleman', 'Bennett', 'Wu', 'Mehta', 'Khoury', 'Kaminski', 'Silva', 'Cruz',
  'Jenkins', 'Wright', 'Park', 'Reddy', 'Saleh', 'Kravchenko', 'Navarro', 'Ramos', 'Powell', 'Foster',
  'Huang', 'Joshi', 'Barakat', 'Wozniak', 'Guerrero', 'Salazar', 'Simmons', 'Hayes', 'Suzuki', 'Verma',
  'Darwish', 'Dabrowski', 'Pineda', 'Aguilar', 'Bryant', 'Cooper', 'Cho', 'Kapoor', 'Karam', 'Babic',
];

const SECOND_SURNAMES = [
  'Rivera', 'Castillo', 'Brooks', 'Morales', 'Park', 'Patel', 'Santos', 'Cruz',
  'Hayes', 'Vega', 'Reyes', 'Soto', 'Navarro', 'Delgado', 'Torres', 'Flores',
  'Vargas', 'Salazar', 'Romero', 'Ortega', 'Molina', 'Campos', 'Rios', 'Ibarra',
];

/**
 * Seeds the database to reach 500 total unique employees (badges 001-500):
 * - Updates global company_name setting and existing 13 employees (001-013) to FDS Packaging.
 * - Generates 487 diverse new employees (014-500) across 6 Client Companies & Industries.
 * - Automatically appends a second surname whenever a First Name + First Surname repeats.
 */
async function main(): Promise<void> {
  console.log('Starting 500-employee seed & FDS Packaging migration...');

  // 1. Update global company_name setting from Fibre Drum Sales -> FDS Packaging
  await prisma.setting.upsert({
    where: { key: 'company_name' },
    update: { value: 'FDS Packaging' },
    create: { key: 'company_name', value: 'FDS Packaging' },
  });

  // 2. Update existing employees (001-013) to FDS Packaging & IBC Reconditioning & Container Logistics
  const existingEmployees = await prisma.employee.findMany({
    orderBy: { badgeNumber: 'asc' },
  });

  const existingBadges = new Set<string>(existingEmployees.map((e) => e.badgeNumber));
  const seenNamePairs = new Set<string>();

  for (const emp of existingEmployees) {
    const firstSurname = emp.lastName.trim().split(/\s+/)[0] || emp.lastName.trim();
    seenNamePairs.add(`${emp.firstName.trim()}|${firstSurname}`.toLowerCase());

    if (
      emp.department === 'Temporary Staff' ||
      emp.department === 'General' ||
      emp.department.toLowerCase().includes('fibre drum') ||
      emp.industry === 'General'
    ) {
      await prisma.employee.update({
        where: { id: emp.id },
        data: {
          department: 'FDS Packaging',
          industry: 'IBC Reconditioning & Container Logistics',
        },
      });
    }
  }

  // Count how many employees are already assigned to each target company
  const refreshedExisting = await prisma.employee.findMany();
  const companyCounts = CLIENT_COMPANIES.map(
    (c) => refreshedExisting.filter((e) => e.department === c.name).length
  );

  // 3. Build 487 new employees (badges 014 through 500)
  const defaultPinHash = await bcrypt.hash('1234', 10);
  const newEmployeesToInsert: Array<{
    badgeNumber: string;
    pinHash: string;
    firstName: string;
    lastName: string;
    department: string;
    industry: string;
    role: string;
    hourlyRate: number;
    overtimeRate: number;
    isActive: boolean;
  }> = [];

  // Intentional showcase pairs at 014-019 so duplicate First + First Surname -> Second Surname is clearly visible
  const showcasePairs: Array<[string, string, number]> = [
    ['Carlos', 'Mendoza', 0],
    ['Carlos', 'Mendoza', 1],
    ['Maria', 'Gonzalez', 2],
    ['Maria', 'Gonzalez', 3],
    ['James', 'Carter', 4],
    ['James', 'Carter', 5],
  ];

  let nextBadgeNum = 14;

  const getNextAvailableBadge = (): string => {
    while (existingBadges.has(String(nextBadgeNum).padStart(3, '0'))) {
      nextBadgeNum++;
    }
    const badge = String(nextBadgeNum).padStart(3, '0');
    existingBadges.add(badge);
    nextBadgeNum++;
    return badge;
  };

  const pushGeneratedEmployee = (firstName: string, baseLastName: string, companyIdx: number): void => {
    const badgeNumber = getNextAvailableBadge();
    const numericBadge = parseInt(badgeNumber, 10);
    const pairKey = `${firstName}|${baseLastName}`.toLowerCase();

    let finalLastName = baseLastName;
    if (seenNamePairs.has(pairKey)) {
      let secondSurname = SECOND_SURNAMES[(numericBadge + companyIdx) % SECOND_SURNAMES.length];
      if (secondSurname.toLowerCase() === baseLastName.toLowerCase()) {
        secondSurname = SECOND_SURNAMES[(numericBadge + companyIdx + 1) % SECOND_SURNAMES.length];
      }
      finalLastName = `${baseLastName} ${secondSurname}`;
    } else {
      seenNamePairs.add(pairKey);
    }

    const company = CLIENT_COMPANIES[companyIdx];
    const role = company.roles[numericBadge % company.roles.length];
    const rateOffset = ((numericBadge % 7) * 0.5);
    const hourlyRate = Number((company.baseRate + rateOffset).toFixed(2));
    const overtimeRate = Number((hourlyRate * 1.5).toFixed(2));

    companyCounts[companyIdx]++;
    newEmployeesToInsert.push({
      badgeNumber,
      pinHash: defaultPinHash,
      firstName,
      lastName: finalLastName,
      department: company.name,
      industry: company.industry,
      role,
      hourlyRate,
      overtimeRate,
      isActive: true,
    });
  };

  const targetTotal = 500;
  const remainingNeeded = Math.max(0, targetTotal - refreshedExisting.length);

  if (remainingNeeded > 0) {
    // Add showcase duplicate-surname pairs first (if still needed)
    for (const [f, l, ci] of showcasePairs) {
      if (newEmployeesToInsert.length >= remainingNeeded) break;
      pushGeneratedEmployee(f, l, ci);
    }

    // Fill remaining employees evenly across the 6 client companies
    let fnIdx = 3;
    let lnIdx = 3;
    while (newEmployeesToInsert.length < remainingNeeded) {
      let compIdx = companyCounts.findIndex((cnt, i) => cnt < CLIENT_COMPANIES[i].targetCount);
      if (compIdx === -1) {
        compIdx = newEmployeesToInsert.length % CLIENT_COMPANIES.length;
      }

      const first = FIRST_NAMES[fnIdx % FIRST_NAMES.length];
      const cycle = Math.floor(fnIdx / FIRST_NAMES.length);
      const last = LAST_NAMES[(lnIdx + cycle * 11) % LAST_NAMES.length];

      pushGeneratedEmployee(first, last, compIdx);
      fnIdx++;
      lnIdx += 3;
    }

    const result = await prisma.employee.createMany({
      data: newEmployeesToInsert,
      skipDuplicates: true,
    });
    console.log(`Inserted ${result.count} new employees.`);
  } else {
    console.log(`Database already has ${refreshedExisting.length} employees; skipping bulk insert.`);
  }

  // 4. Print final verification breakdown
  const finalTotal = await prisma.employee.count();
  const byCompany = await prisma.employee.groupBy({
    by: ['department', 'industry'],
    _count: { id: true },
    orderBy: { department: 'asc' },
  });

  console.log(`\nFinal Employee Count: ${finalTotal}`);
  for (const row of byCompany) {
    console.log(`  - ${row.department} (${row.industry}): ${row._count.id}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
