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
      lockDeviceRegistration: map.lock_device_registration === '1',
      operatingMode: (map.operating_mode === 'kiosk' ? 'kiosk' : 'admin') as 'kiosk' | 'admin',
      kioskPairingCode: map.kiosk_pairing_code || 'SURESTAFF-2026',
      // Punch Time Rounding & Grace Windows
      enablePunchRounding: map.enable_punch_rounding !== undefined ? map.enable_punch_rounding === '1' : true,
      shiftStartTime: map.shift_start_time || '06:00',
      signInEarlyGraceMinutes: parseInt(map.sign_in_early_grace_minutes || '10', 10),
      signInLateGraceMinutes: parseInt(map.sign_in_late_grace_minutes || '5', 10),
      shiftEndTime: map.shift_end_time || '16:30',
      signOutEarlyGraceMinutes: parseInt(map.sign_out_early_grace_minutes || '5', 10),
      signOutLateGraceMinutes: parseInt(map.sign_out_late_grace_minutes || '10', 10),
      saturdayShiftStartTime: map.saturday_shift_start_time || '05:00',
      saturdayShiftEndTime: map.saturday_shift_end_time || '12:00',
      csvHourRounder: map.csv_hour_rounder !== undefined ? map.csv_hour_rounder === '1' : true,
      lastNameOrder: map.last_name_order === '1',
      punchSound: map.punch_sound !== undefined ? map.punch_sound === '1' : true,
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
    if (settings.lockDeviceRegistration !== undefined) {
      updateStmt.run('lock_device_registration', settings.lockDeviceRegistration ? '1' : '0');
    }
    if (settings.operatingMode !== undefined) {
      updateStmt.run('operating_mode', settings.operatingMode === 'admin' ? 'admin' : 'kiosk');
    }
    if (settings.kioskPairingCode !== undefined) {
      updateStmt.run('kiosk_pairing_code', settings.kioskPairingCode.trim().toUpperCase());
    }
    // Punch Time Rounding & Grace Windows
    if (settings.enablePunchRounding !== undefined) {
      updateStmt.run('enable_punch_rounding', settings.enablePunchRounding ? '1' : '0');
    }
    if (settings.shiftStartTime !== undefined) {
      updateStmt.run('shift_start_time', settings.shiftStartTime.trim());
    }
    if (settings.signInEarlyGraceMinutes !== undefined) {
      updateStmt.run('sign_in_early_grace_minutes', String(Math.max(0, settings.signInEarlyGraceMinutes)));
    }
    if (settings.signInLateGraceMinutes !== undefined) {
      updateStmt.run('sign_in_late_grace_minutes', String(Math.max(0, settings.signInLateGraceMinutes)));
    }
    if (settings.shiftEndTime !== undefined) {
      updateStmt.run('shift_end_time', settings.shiftEndTime.trim());
    }
    if (settings.signOutEarlyGraceMinutes !== undefined) {
      updateStmt.run('sign_out_early_grace_minutes', String(Math.max(0, settings.signOutEarlyGraceMinutes)));
    }
    if (settings.signOutLateGraceMinutes !== undefined) {
      updateStmt.run('sign_out_late_grace_minutes', String(Math.max(0, settings.signOutLateGraceMinutes)));
    }
    if (settings.saturdayShiftStartTime !== undefined) {
      updateStmt.run('saturday_shift_start_time', settings.saturdayShiftStartTime.trim());
    }
    if (settings.saturdayShiftEndTime !== undefined) {
      updateStmt.run('saturday_shift_end_time', settings.saturdayShiftEndTime.trim());
    }
    if (settings.csvHourRounder !== undefined) {
      updateStmt.run('csv_hour_rounder', settings.csvHourRounder ? '1' : '0');
    }
    if (settings.lastNameOrder !== undefined) {
      updateStmt.run('last_name_order', settings.lastNameOrder ? '1' : '0');
    }
    if (settings.punchSound !== undefined) {
      updateStmt.run('punch_sound', settings.punchSound ? '1' : '0');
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
