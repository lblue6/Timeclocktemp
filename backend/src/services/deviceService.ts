import crypto from 'crypto';
import { db } from '../config/database';
import { AuthorizedDevice, DeviceRole } from '../types';

/**
 * Service managing device registration, cryptographic tokens, and hardware authorization.
 * Allows client managers to bind specific physical devices (iPad Kiosk, Admin PC).
 */
export class DeviceService {
  /**
   * Checks if device authorization is enforced globally.
   */
  public static isAuthRequired(): boolean {
    const row = db.prepare(`SELECT value FROM settings WHERE key = 'require_device_authorization'`).get() as { value: string } | undefined;
    return row?.value === '1';
  }

  /**
   * Checks if new device registration is locked.
   * When true, unauthorized devices are prevented from pairing and are shown the restricted screen.
   */
  public static isRegistrationLocked(): boolean {
    const row = db.prepare(`SELECT value FROM settings WHERE key = 'lock_device_registration'`).get() as { value: string } | undefined;
    return row?.value === '1';
  }

  /**
   * Retrieves the current system pairing code.
   */
  public static getPairingCode(): string {
    const row = db.prepare(`SELECT value FROM settings WHERE key = 'kiosk_pairing_code'`).get() as { value: string } | undefined;
    return row?.value || 'SURESTAFF-2026';
  }

  /**
   * Verifies if a given deviceId is authorized for the requested role.
   */
  public static verifyDevice(deviceId: string, requiredRole?: DeviceRole): {
    isAuthorized: boolean;
    device: AuthorizedDevice | null;
    requireAuth: boolean;
    isRegistrationLocked: boolean;
  } {
    const requireAuth = DeviceService.isAuthRequired();
    const isRegistrationLocked = DeviceService.isRegistrationLocked();

    // If authorization enforcement is disabled (Dev / Demo mode), allow immediately
    if (!requireAuth) {
      return { isAuthorized: true, device: null, requireAuth: false, isRegistrationLocked };
    }

    if (!deviceId || deviceId.trim().length === 0) {
      return { isAuthorized: false, device: null, requireAuth: true, isRegistrationLocked };
    }

    const row = db.prepare(`
      SELECT id, device_id, device_name, device_role, ip_address, user_agent, last_seen_at, created_at
      FROM authorized_devices
      WHERE device_id = ?
    `).get(deviceId.trim()) as any;

    if (!row) {
      return { isAuthorized: false, device: null, requireAuth: true, isRegistrationLocked };
    }

    // Update last seen timestamp
    db.prepare(`UPDATE authorized_devices SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?`).run(row.id);

    const device: AuthorizedDevice = {
      id: row.id,
      deviceId: row.device_id,
      deviceName: row.device_name,
      deviceRole: row.device_role as DeviceRole,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      lastSeenAt: row.last_seen_at,
      createdAt: row.created_at,
    };

    if (requiredRole && device.deviceRole !== requiredRole && device.deviceRole !== 'ADMIN') {
      return { isAuthorized: false, device, requireAuth: true, isRegistrationLocked };
    }

    return { isAuthorized: true, device, requireAuth: true, isRegistrationLocked };
  }

  /**
   * Registers and authorizes a new physical device using the pairing code.
   */
  public static registerDevice(
    pairingCode: string,
    deviceName: string,
    deviceRole: DeviceRole = 'KIOSK',
    ipAddress?: string,
    userAgent?: string
  ): { deviceId: string; device: AuthorizedDevice } {
    // Check if new device registration is currently locked
    if (DeviceService.isRegistrationLocked()) {
      throw new Error('New device registration is currently locked by the administrator. Contact your supervisor to enable pairing.');
    }

    const validCode = DeviceService.getPairingCode();

    if (pairingCode.trim().toUpperCase() !== validCode.trim().toUpperCase()) {
      throw new Error('Invalid Device Pairing Code. Please obtain the correct code from the Administrator.');
    }

    const deviceId = 'dev_' + crypto.randomBytes(24).toString('hex');
    const name = deviceName?.trim() || (deviceRole === 'ADMIN' ? 'Admin Workstation' : 'Kiosk Punch Terminal');

    const result = db.prepare(`
      INSERT INTO authorized_devices (device_id, device_name, device_role, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?)
    `).run(deviceId, name, deviceRole, ipAddress || null, userAgent || null);

    const device: AuthorizedDevice = {
      id: Number(result.lastInsertRowid),
      deviceId,
      deviceName: name,
      deviceRole,
      ipAddress,
      userAgent,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    return { deviceId, device };
  }

  /**
   * Retrieves all authorized devices for the admin management table.
   */
  public static getAll(): AuthorizedDevice[] {
    const rows = db.prepare(`
      SELECT id, device_id, device_name, device_role, ip_address, user_agent, last_seen_at, created_at
      FROM authorized_devices
      ORDER BY created_at DESC
    `).all() as any[];

    return rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      deviceName: r.device_name,
      deviceRole: r.device_role as DeviceRole,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      lastSeenAt: r.last_seen_at,
      createdAt: r.created_at,
    }));
  }

  /**
   * Revokes authorization for a device by database ID.
   */
  public static revoke(id: number): boolean {
    const result = db.prepare(`DELETE FROM authorized_devices WHERE id = ?`).run(id);
    return result.changes > 0;
  }

  /**
   * Updates global device authorization settings.
   */
  public static updateSettings(
    requireAuth: boolean,
    newPairingCode?: string,
    lockDeviceRegistration?: boolean
  ): void {
    const updateStmt = db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`);
    updateStmt.run('require_device_authorization', requireAuth ? '1' : '0');

    if (lockDeviceRegistration !== undefined) {
      updateStmt.run('lock_device_registration', lockDeviceRegistration ? '1' : '0');
    }

    if (newPairingCode && newPairingCode.trim().length > 0) {
      updateStmt.run('kiosk_pairing_code', newPairingCode.trim().toUpperCase());
    }
  }
}
