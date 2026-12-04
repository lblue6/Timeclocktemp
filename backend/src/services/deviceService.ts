import crypto from 'crypto';
import { prisma } from '../config/database';
import { AuthorizedDevice, DeviceRole } from '../types';

/**
 * Service managing device registration, cryptographic tokens, and hardware authorization in PostgreSQL.
 */
export class DeviceService {
  /**
   * Checks if device authorization is enforced globally.
   */
  public static async isAuthRequired(): Promise<boolean> {
    const row = await prisma.setting.findUnique({ where: { key: 'require_device_authorization' } });
    return row?.value === '1';
  }

  /**
   * Checks if new device registration is locked.
   */
  public static async isRegistrationLocked(): Promise<boolean> {
    const row = await prisma.setting.findUnique({ where: { key: 'lock_device_registration' } });
    return row?.value === '1';
  }

  /**
   * Retrieves the current system pairing code.
   */
  public static async getPairingCode(): Promise<string> {
    const row = await prisma.setting.findUnique({ where: { key: 'kiosk_pairing_code' } });
    return row?.value || 'SURESTAFF-2026';
  }

  /**
   * Verifies if a given deviceId is authorized for the requested role.
   */
  public static async verifyDevice(
    deviceId: string,
    requiredRole?: DeviceRole
  ): Promise<{
    isAuthorized: boolean;
    device: AuthorizedDevice | null;
    requireAuth: boolean;
    isRegistrationLocked: boolean;
  }> {
    const [requireAuth, isRegistrationLocked] = await Promise.all([
      DeviceService.isAuthRequired(),
      DeviceService.isRegistrationLocked(),
    ]);

    if (!requireAuth) {
      return { isAuthorized: true, device: null, requireAuth: false, isRegistrationLocked };
    }

    if (!deviceId || deviceId.trim().length === 0) {
      return { isAuthorized: false, device: null, requireAuth: true, isRegistrationLocked };
    }

    const row = await prisma.authorizedDevice.findUnique({
      where: { deviceId: deviceId.trim() },
    });

    if (!row) {
      return { isAuthorized: false, device: null, requireAuth: true, isRegistrationLocked };
    }

    const updated = await prisma.authorizedDevice.update({
      where: { id: row.id },
      data: { lastSeenAt: new Date() },
      include: { branch: true },
    });

    const device: AuthorizedDevice = {
      id: updated.id,
      deviceId: updated.deviceId,
      deviceName: updated.deviceName,
      deviceRole: updated.deviceRole as DeviceRole,
      branchId: updated.branchId ?? null,
      branchCode: updated.branch?.code ?? null,
      branchName: updated.branch?.name ?? null,
      ipAddress: updated.ipAddress ?? undefined,
      userAgent: updated.userAgent ?? undefined,
      lastSeenAt: updated.lastSeenAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
    };

    if (requiredRole && device.deviceRole !== requiredRole && device.deviceRole !== 'ADMIN') {
      return { isAuthorized: false, device, requireAuth: true, isRegistrationLocked };
    }

    return { isAuthorized: true, device, requireAuth: true, isRegistrationLocked };
  }

  /**
   * Registers and authorizes a new physical device using the pairing code.
   */
  public static async registerDevice(
    pairingCode: string,
    deviceName: string,
    deviceRole: DeviceRole = 'KIOSK',
    ipAddress?: string,
    userAgent?: string
  ): Promise<{ deviceId: string; device: AuthorizedDevice }> {
    if (await DeviceService.isRegistrationLocked()) {
      throw new Error(
        'New device registration is currently locked by the administrator. Contact your supervisor to enable pairing.'
      );
    }

    const validCode = await DeviceService.getPairingCode();
    if (pairingCode.trim().toUpperCase() !== validCode.trim().toUpperCase()) {
      throw new Error('Invalid Device Pairing Code. Please obtain the correct code from the Administrator.');
    }

    const deviceId = 'dev_' + crypto.randomBytes(24).toString('hex');
    const name = deviceName?.trim() || (deviceRole === 'ADMIN' ? 'Admin Workstation' : 'Kiosk Punch Terminal');

    const created = await prisma.authorizedDevice.create({
      data: {
        deviceId,
        deviceName: name,
        deviceRole,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
      },
    });

    const device: AuthorizedDevice = {
      id: created.id,
      deviceId: created.deviceId,
      deviceName: created.deviceName,
      deviceRole: created.deviceRole as DeviceRole,
      ipAddress: created.ipAddress ?? undefined,
      userAgent: created.userAgent ?? undefined,
      lastSeenAt: created.lastSeenAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    };

    return { deviceId, device };
  }

  /**
   * Resolves the assigned branch ID for a given kiosk device token, if configured.
   */
  public static async getBranchIdByDeviceToken(deviceId?: string): Promise<number | null> {
    if (!deviceId || !deviceId.trim()) return null;
    const row = await prisma.authorizedDevice.findUnique({
      where: { deviceId: deviceId.trim() },
      select: { branchId: true },
    });
    return row?.branchId ?? null;
  }

  /**
   * Assigns or clears the corporate branch associated with an authorized kiosk/workstation.
   */
  public static async assignBranch(id: number, branchId: number | null): Promise<AuthorizedDevice> {
    const updated = await prisma.authorizedDevice.update({
      where: { id },
      data: { branchId },
      include: { branch: true },
    });

    return {
      id: updated.id,
      deviceId: updated.deviceId,
      deviceName: updated.deviceName,
      deviceRole: updated.deviceRole as DeviceRole,
      branchId: updated.branchId ?? null,
      branchCode: updated.branch?.code ?? null,
      branchName: updated.branch?.name ?? null,
      ipAddress: updated.ipAddress ?? undefined,
      userAgent: updated.userAgent ?? undefined,
      lastSeenAt: updated.lastSeenAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
    };
  }

  /**
   * Retrieves all authorized devices for the admin management table.
   */
  public static async getAll(): Promise<AuthorizedDevice[]> {
    const rows = await prisma.authorizedDevice.findMany({
      include: { branch: true },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => ({
      id: r.id,
      deviceId: r.deviceId,
      deviceName: r.deviceName,
      deviceRole: r.deviceRole as DeviceRole,
      branchId: r.branchId ?? null,
      branchCode: r.branch?.code ?? null,
      branchName: r.branch?.name ?? null,
      ipAddress: r.ipAddress ?? undefined,
      userAgent: r.userAgent ?? undefined,
      lastSeenAt: r.lastSeenAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Revokes authorization for a device by database ID.
   */
  public static async revoke(id: number): Promise<boolean> {
    try {
      await prisma.authorizedDevice.delete({ where: { id } });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        return false;
      }
      throw err;
    }
  }

  /**
   * Updates global device authorization settings atomically.
   */
  public static async updateSettings(
    requireAuth: boolean,
    newPairingCode?: string,
    lockDeviceRegistration?: boolean
  ): Promise<void> {
    const entries: Array<[string, string]> = [['require_device_authorization', requireAuth ? '1' : '0']];

    if (lockDeviceRegistration !== undefined) {
      entries.push(['lock_device_registration', lockDeviceRegistration ? '1' : '0']);
    }

    if (newPairingCode && newPairingCode.trim().length > 0) {
      entries.push(['kiosk_pairing_code', newPairingCode.trim().toUpperCase()]);
    }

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
}
