import bcrypt from 'bcryptjs';
import { db } from '../config/database';
import { SystemSettings } from '../types';

/**
 * Service managing global application configuration and Admin authentication.
 */
export class SettingsService {
  /**
   * Retrieves all public system settings.
   */
  public static getSettings(): SystemSettings {
    const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    return {
      companyName: map.company_name || 'Fibre Drum Sales , Inc.',
      punchSuccessTimeoutSeconds: parseInt(map.punch_success_timeout_seconds || '4', 10),
      adminPinHash: '', // Never leak hash
      allowSelfPinChange: map.allow_self_pin_change === '1',
      duplicatePunchThresholdSeconds: parseInt(map.duplicate_punch_threshold_seconds || '60', 10),
      requireDeviceAuthorization: map.require_device_authorization === '1',
      kioskPairingCode: map.kiosk_pairing_code || 'SURESTAFF-2026',
    };
  }

  /**
   * Updates individual setting values.
   */
  public static updateSettings(settings: Partial<SystemSettings>): void {
    const updateStmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

    if (settings.companyName !== undefined) {
      updateStmt.run('company_name', settings.companyName.trim());
    }
    if (settings.punchSuccessTimeoutSeconds !== undefined) {
      updateStmt.run('punch_success_timeout_seconds', String(settings.punchSuccessTimeoutSeconds));
    }
    if (settings.duplicatePunchThresholdSeconds !== undefined) {
      updateStmt.run('duplicate_punch_threshold_seconds', String(settings.duplicatePunchThresholdSeconds));
    }
    if (settings.allowSelfPinChange !== undefined) {
      updateStmt.run('allow_self_pin_change', settings.allowSelfPinChange ? '1' : '0');
    }
    if (settings.requireDeviceAuthorization !== undefined) {
      updateStmt.run('require_device_authorization', settings.requireDeviceAuthorization ? '1' : '0');
    }
    if (settings.kioskPairingCode !== undefined) {
      updateStmt.run('kiosk_pairing_code', settings.kioskPairingCode.trim().toUpperCase());
    }
  }

  /**
   * Verifies the administrator access PIN.
   */
  public static verifyAdminPin(pin: string): boolean {
    const row = db.prepare(`SELECT value FROM settings WHERE key = 'admin_pin_hash'`).get() as { value: string } | undefined;
    if (!row) {
      // Fallback: compare against default '1234'
      return pin.trim() === '1234';
    }
    return bcrypt.compareSync(pin.trim(), row.value);
  }

  /**
   * Updates the admin PIN.
   */
  public static updateAdminPin(currentPin: string, newPin: string): boolean {
    if (!SettingsService.verifyAdminPin(currentPin)) {
      throw new Error('Current Admin PIN is incorrect.');
    }

    if (newPin.trim().length < 4) {
      throw new Error('New Admin PIN must be at least 4 digits.');
    }

    const newHash = bcrypt.hashSync(newPin.trim(), 10);
    db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_pin_hash', ?)`).run(newHash);
    return true;
  }
}
