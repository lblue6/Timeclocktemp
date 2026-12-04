import bcrypt from 'bcryptjs';
import { prisma } from '../config/database';
import { SystemSettings } from '../types';

/**
 * Service managing global application configuration and Admin authentication in PostgreSQL.
 */
export class SettingsService {
  /**
   * Retrieves all public system settings.
   */
  public static async getSettings(): Promise<SystemSettings> {
    const rows = await prisma.setting.findMany();
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = r.value;
    }

    return {
      companyName: map.company_name || 'FDS Packaging',
      punchSuccessTimeoutSeconds: parseInt(map.punch_success_timeout_seconds || '4', 10),
      adminPinHash: '', // Never expose hash to clients
      allowSelfPinChange: map.allow_self_pin_change === '1',
      duplicatePunchThresholdSeconds: parseInt(map.duplicate_punch_threshold_seconds || '60', 10),
      requireDeviceAuthorization: map.require_device_authorization === '1',
      lockDeviceRegistration: map.lock_device_registration === '1',
      operatingMode: (map.operating_mode === 'kiosk' ? 'kiosk' : 'admin') as 'kiosk' | 'admin',
      kioskPairingCode: map.kiosk_pairing_code || 'SURESTAFF-2026',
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
   * Atomically updates one or more system setting values inside a PostgreSQL transaction.
   */
  public static async updateSettings(settings: Partial<SystemSettings>): Promise<void> {
    const entries: Array<[string, string]> = [];

    if (settings.companyName !== undefined) {
      entries.push(['company_name', settings.companyName.trim()]);
    }
    if (settings.punchSuccessTimeoutSeconds !== undefined) {
      entries.push(['punch_success_timeout_seconds', String(settings.punchSuccessTimeoutSeconds)]);
    }
    if (settings.duplicatePunchThresholdSeconds !== undefined) {
      entries.push(['duplicate_punch_threshold_seconds', String(settings.duplicatePunchThresholdSeconds)]);
    }
    if (settings.allowSelfPinChange !== undefined) {
      entries.push(['allow_self_pin_change', settings.allowSelfPinChange ? '1' : '0']);
    }
    if (settings.requireDeviceAuthorization !== undefined) {
      entries.push(['require_device_authorization', settings.requireDeviceAuthorization ? '1' : '0']);
    }
    if (settings.lockDeviceRegistration !== undefined) {
      entries.push(['lock_device_registration', settings.lockDeviceRegistration ? '1' : '0']);
    }
    if (settings.operatingMode !== undefined) {
      entries.push(['operating_mode', settings.operatingMode === 'admin' ? 'admin' : 'kiosk']);
    }
    if (settings.kioskPairingCode !== undefined) {
      entries.push(['kiosk_pairing_code', settings.kioskPairingCode.trim().toUpperCase()]);
    }
    if (settings.enablePunchRounding !== undefined) {
      entries.push(['enable_punch_rounding', settings.enablePunchRounding ? '1' : '0']);
    }
    if (settings.shiftStartTime !== undefined) {
      entries.push(['shift_start_time', settings.shiftStartTime.trim()]);
    }
    if (settings.signInEarlyGraceMinutes !== undefined) {
      entries.push(['sign_in_early_grace_minutes', String(Math.max(0, settings.signInEarlyGraceMinutes))]);
    }
    if (settings.signInLateGraceMinutes !== undefined) {
      entries.push(['sign_in_late_grace_minutes', String(Math.max(0, settings.signInLateGraceMinutes))]);
    }
    if (settings.shiftEndTime !== undefined) {
      entries.push(['shift_end_time', settings.shiftEndTime.trim()]);
    }
    if (settings.signOutEarlyGraceMinutes !== undefined) {
      entries.push(['sign_out_early_grace_minutes', String(Math.max(0, settings.signOutEarlyGraceMinutes))]);
    }
    if (settings.signOutLateGraceMinutes !== undefined) {
      entries.push(['sign_out_late_grace_minutes', String(Math.max(0, settings.signOutLateGraceMinutes))]);
    }
    if (settings.saturdayShiftStartTime !== undefined) {
      entries.push(['saturday_shift_start_time', settings.saturdayShiftStartTime.trim()]);
    }
    if (settings.saturdayShiftEndTime !== undefined) {
      entries.push(['saturday_shift_end_time', settings.saturdayShiftEndTime.trim()]);
    }
    if (settings.csvHourRounder !== undefined) {
      entries.push(['csv_hour_rounder', settings.csvHourRounder ? '1' : '0']);
    }
    if (settings.lastNameOrder !== undefined) {
      entries.push(['last_name_order', settings.lastNameOrder ? '1' : '0']);
    }
    if (settings.punchSound !== undefined) {
      entries.push(['punch_sound', settings.punchSound ? '1' : '0']);
    }

    if (entries.length === 0) return;

    await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.setting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        })
      )
    );
  }

  /**
   * Verifies the administrator access PIN.
   */
  public static async verifyAdminPin(pin: string): Promise<boolean> {
    const row = await prisma.setting.findUnique({ where: { key: 'admin_pin_hash' } });
    if (!row) {
      return pin.trim() === '1234';
    }
    return bcrypt.compare(pin.trim(), row.value);
  }

  /**
   * Updates the admin PIN.
   */
  public static async updateAdminPin(currentPin: string, newPin: string): Promise<boolean> {
    const isValid = await SettingsService.verifyAdminPin(currentPin);
    if (!isValid) {
      throw new Error('Current Admin PIN is incorrect.');
    }

    if (newPin.trim().length < 4) {
      throw new Error('New Admin PIN must be at least 4 digits.');
    }

    const newHash = await bcrypt.hash(newPin.trim(), 10);
    await prisma.setting.upsert({
      where: { key: 'admin_pin_hash' },
      update: { value: newHash },
      create: { key: 'admin_pin_hash', value: newHash },
    });
    return true;
  }
}
