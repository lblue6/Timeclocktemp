import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';

// Ensure data directory exists
const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'timeclock.sqlite');
export const db = new Database(dbPath);

// Enable Foreign Keys, WAL mode, and FULL synchronous durability for Fly.io volume persistence
db.pragma('journal_mode = WAL');
db.pragma('synchronous = FULL');
db.pragma('foreign_keys = ON');

/**
 * Checkpoints the Write-Ahead Log (WAL) and closes the SQLite connection cleanly
 * before container shutdown (e.g., when Fly.io auto-stops the machine at night).
 */
export function closeDatabase(): void {
  try {
    if (db.open) {
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.close();
    }
  } catch (err) {
    console.error('Error closing SQLite database during shutdown:', err);
  }
}

/**
 * Initializes the database tables, indices, and seeds real employee roster.
 */
export function initializeDatabase(): void {
  // 1. Create employees table
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      badge_number TEXT NOT NULL UNIQUE,
      pin_hash TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Temporary Staff',
      role TEXT NOT NULL DEFAULT 'Production Worker',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Create punches table
  db.exec(`
    CREATE TABLE IF NOT EXISTS punches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      badge_number TEXT NOT NULL,
      punch_type TEXT NOT NULL DEFAULT 'IN',
      punched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      raw_punched_at DATETIME,
      notes TEXT,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );
  `);

  // Safe migration for existing databases: ensure raw_punched_at column exists
  try {
    const tableInfo = db.prepare(`PRAGMA table_info(punches)`).all() as { name: string }[];
    const hasRawPunchedAt = tableInfo.some((col) => col.name === 'raw_punched_at');
    if (!hasRawPunchedAt) {
      db.exec(`ALTER TABLE punches ADD COLUMN raw_punched_at DATETIME;`);
    }
  } catch (err) {
    console.error('Error migrating punches table schema:', err);
  }

  // 3. Create settings table
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // 4. Create authorized_devices table for production device locking
  db.exec(`
    CREATE TABLE IF NOT EXISTS authorized_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL UNIQUE,
      device_name TEXT NOT NULL,
      device_role TEXT NOT NULL DEFAULT 'KIOSK',
      ip_address TEXT,
      user_agent TEXT,
      last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 5. Create shift_overrides table for manual daily status overrides (WORKING, LATE, COMPLETED, OFF, VACATION)
  db.exec(`
    CREATE TABLE IF NOT EXISTS shift_overrides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      shift_date TEXT NOT NULL,
      status TEXT NOT NULL,
      notes TEXT,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(employee_id, shift_date),
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );
  `);

  // 6. Create performance indices
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_employees_badge ON employees(badge_number);
    CREATE INDEX IF NOT EXISTS idx_employees_active ON employees(is_active);
    CREATE INDEX IF NOT EXISTS idx_punches_employee_id ON punches(employee_id);
    CREATE INDEX IF NOT EXISTS idx_punches_punched_at ON punches(punched_at);
    CREATE INDEX IF NOT EXISTS idx_devices_device_id ON authorized_devices(device_id);
    CREATE INDEX IF NOT EXISTS idx_shift_overrides_emp_date ON shift_overrides(employee_id, shift_date);
  `);

  // Seed default settings
  seedDefaultSettings();

  // Seed / Sync the 13 real employees from SURESTAFF sheet
  seedSureStaffEmployees();
}

/**
 * Seeds default system settings.
 */
function seedDefaultSettings(): void {
  const checkSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');

  const defaults: Record<string, string> = {
    company_name: 'Fibre Drum Sales , Inc.',
    punch_success_timeout_seconds: '4',
    admin_pin_hash: bcrypt.hashSync('1234', 10), // Default Admin PIN: 1234
    allow_self_pin_change: '1',
    duplicate_punch_threshold_seconds: '60',
    min_sign_out_threshold_seconds: '3600', // 1 hour minimum required before allowing Sign Out
    require_device_authorization: '0', // Defaults to 0 for seamless local dev/demo testing
    lock_device_registration: '0', // 1 = Registration locked (shows restricted screen to new devices), 0 = Open for pairing
    operating_mode: 'admin', // 'admin' = direct admin portal workstation (default), 'kiosk' = punch terminal
    kiosk_pairing_code: 'SURESTAFF-2026', // Pairing key for production binding
    // Punch Time Rounding & Grace Windows defaults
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
  };

  for (const [key, value] of Object.entries(defaults)) {
    const existing = checkSetting.get(key);
    if (!existing) {
      insertSetting.run(key, value);
    }
  }
}

/**
 * Seeds the initial 13 employees from the SURESTAFF Temporary Employee Sign-In Sheet (Badges 001 to 013).
 *
 * Executed idempotently ONLY once on a fresh database initialization so that subsequent
 * administrative changes (badge updates, deactivations, or newly added employees)
 * persist permanently across container restarts and deployments.
 */
export function seedSureStaffEmployees(): void {
  const seedFlagKey = 'initial_roster_seeded';
  const seedFlag = db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .get(seedFlagKey) as { value: string } | undefined;

  if (seedFlag?.value === '1') {
    return;
  }

  const existingCount = db
    .prepare('SELECT COUNT(*) as count FROM employees')
    .get() as { count: number };

  // If employees already exist in the database, mark roster as seeded and preserve existing data
  if (existingCount.count > 0) {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(seedFlagKey, '1');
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

  const defaultPinHash = bcrypt.hashSync('1234', 10);

  const insertEmp = db.prepare(`
    INSERT OR IGNORE INTO employees (badge_number, pin_hash, first_name, last_name, department, role, is_active)
    VALUES (?, ?, ?, ?, 'Temporary Staff', 'Production Worker', 1)
  `);

  const seedTransaction = db.transaction(() => {
    for (const emp of realEmployees) {
      insertEmp.run(emp.badge, defaultPinHash, emp.first, emp.last);
    }
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(seedFlagKey, '1');
  });

  seedTransaction();
}
