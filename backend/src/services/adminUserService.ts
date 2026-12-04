import bcrypt from 'bcryptjs';
import { AdminUser as PrismaAdminUser, Branch as PrismaBranch } from '@prisma/client';
import { prisma } from '../config/database';
import {
  AdminRole,
  AdminSession,
  AdminUserPublic,
  CreateAdminUserDTO,
  UpdateAdminUserDTO,
} from '../types';
import { SettingsService } from './settingsService';
import { SSEService } from './sseService';

type AdminUserWithBranch = PrismaAdminUser & { branch?: PrismaBranch | null };

/**
 * Service managing Role-Based Access Control (RBAC) for Admin Portal users:
 * - CORPORATE_ADMIN: Full visibility across all SURESTAFF branches, settings, and devices.
 * - BRANCH_MANAGER: Scoped to their assigned regional branch (e.g., Blue Island BI-01).
 */
export class AdminUserService {
  private static toPublic(row: AdminUserWithBranch): AdminUserPublic {
    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      role: row.role as AdminRole,
      branchId: row.branchId ?? null,
      branchCode: row.branch?.code ?? null,
      branchName: row.branch?.name ?? null,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private static toSession(row: AdminUserWithBranch): AdminSession {
    return {
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      role: row.role as AdminRole,
      branchId: row.role === 'CORPORATE_ADMIN' ? null : row.branchId ?? null,
      branchCode: row.role === 'CORPORATE_ADMIN' ? null : row.branch?.code ?? null,
      branchName: row.role === 'CORPORATE_ADMIN' ? null : row.branch?.name ?? null,
    };
  }

  /**
   * Lists all admin users (excluding PIN hashes) ordered by role and display name.
   */
  public static async getAll(): Promise<AdminUserPublic[]> {
    const rows = await prisma.adminUser.findMany({
      include: { branch: true },
      orderBy: [{ role: 'desc' }, { displayName: 'asc' }],
    });
    return rows.map(AdminUserService.toPublic);
  }

  /**
   * Authenticates an Admin Portal user by PIN (and optional username / branch identifier).
   * Remains 100% backward-compatible with the legacy global Admin PIN.
   */
  public static async authenticate(pin: string, username?: string): Promise<AdminSession | null> {
    const trimmedPin = pin.trim();
    if (!trimmedPin) return null;

    const cleanIdentifier = (username || '').trim().replace(/^@+/, '').toLowerCase();
    const isCorporateAlias =
      cleanIdentifier === 'corporate' ||
      cleanIdentifier === 'corporate hq' ||
      cleanIdentifier === 'hq' ||
      cleanIdentifier === 'admin' ||
      cleanIdentifier === 'hq-ita';

    // Load active RBAC accounts safely (gracefully handles pre-migration environments)
    let activeUsers: AdminUserWithBranch[] = [];
    try {
      activeUsers = await prisma.adminUser.findMany({
        where: { isActive: true },
        include: { branch: true },
        orderBy: [{ role: 'desc' }, { id: 'asc' }],
      });
    } catch {
      activeUsers = [];
    }

    // 1. Explicit username / profile / branch selection
    if (cleanIdentifier.length > 0) {
      const matchedUser = activeUsers.find((u) => {
        const uName = u.username.toLowerCase();
        const uDisplay = u.displayName.toLowerCase();
        const bCode = (u.branch?.code || '').toLowerCase();
        const bName = (u.branch?.name || '').toLowerCase();
        return (
          uName === cleanIdentifier ||
          uDisplay === cleanIdentifier ||
          (bCode && bCode === cleanIdentifier) ||
          (bName && bName === cleanIdentifier) ||
          (isCorporateAlias && u.role === 'CORPORATE_ADMIN')
        );
      });

      if (matchedUser) {
        const isMatch = await bcrypt.compare(trimmedPin, matchedUser.pinHash);
        if (isMatch) return AdminUserService.toSession(matchedUser);

        // Corporate HQ accounts also accept the global Admin PIN configured in Settings
        if (matchedUser.role === 'CORPORATE_ADMIN') {
          const legacyValid = await SettingsService.verifyAdminPin(trimmedPin);
          if (legacyValid) return AdminUserService.toSession(matchedUser);
        }
        return null;
      }

      // Fallback for Corporate HQ alias when admin_users table has not been seeded yet
      if (isCorporateAlias) {
        const legacyValid = await SettingsService.verifyAdminPin(trimmedPin);
        if (legacyValid) {
          return {
            id: 0,
            username: 'corporate',
            displayName: 'Corporate HQ Admin (Itasca)',
            role: 'CORPORATE_ADMIN',
            branchId: null,
            branchCode: null,
            branchName: null,
          };
        }
      }

      return null;
    }

    // 2. PIN-only login (auto-detect): check active RBAC users first so unique branch PINs match accurately
    for (const user of activeUsers) {
      const isMatch = await bcrypt.compare(trimmedPin, user.pinHash);
      if (isMatch) {
        return AdminUserService.toSession(user);
      }
    }

    // 3. Fallback to global Settings Admin PIN for Corporate HQ backward compatibility
    const isGlobalCorporatePin = await SettingsService.verifyAdminPin(trimmedPin);
    if (isGlobalCorporatePin) {
      const corpUser = activeUsers.find((u) => u.role === 'CORPORATE_ADMIN');
      if (corpUser) return AdminUserService.toSession(corpUser);
      return {
        id: 0,
        username: 'corporate',
        displayName: 'Corporate HQ Admin (Itasca)',
        role: 'CORPORATE_ADMIN',
        branchId: null,
        branchCode: null,
        branchName: null,
      };
    }

    return null;
  }

  /**
   * Creates a new Corporate Admin or Branch Manager account.
   */
  public static async create(dto: CreateAdminUserDTO): Promise<AdminUserPublic> {
    const username = dto.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const displayName = dto.displayName.trim();
    const pin = dto.pin.trim();

    if (!username || !displayName) {
      throw new Error('Username and display name are required.');
    }
    if (pin.length < 4) {
      throw new Error('Admin PIN must be at least 4 digits.');
    }
    if (dto.role === 'BRANCH_MANAGER' && !dto.branchId) {
      throw new Error('A Branch Manager must be assigned to a specific branch.');
    }

    const existing = await prisma.adminUser.findUnique({ where: { username } });
    if (existing) {
      throw new Error(`Admin username "${username}" is already in use.`);
    }

    const pinHash = await bcrypt.hash(pin, 10);

    const created = await prisma.adminUser.create({
      data: {
        username,
        displayName,
        pinHash,
        role: dto.role,
        branchId: dto.role === 'CORPORATE_ADMIN' ? null : dto.branchId ?? null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
      include: { branch: true },
    });

    const result = AdminUserService.toPublic(created);
    SSEService.broadcast('BRANCH_UPDATED', { action: 'adminUserCreated', adminUser: result });
    return result;
  }

  /**
   * Updates an existing admin user's role, assigned branch, active status, or PIN.
   */
  public static async update(id: number, dto: UpdateAdminUserDTO): Promise<AdminUserPublic> {
    const existing = await prisma.adminUser.findUnique({ where: { id } });
    if (!existing) {
      throw new Error(`Admin user #${id} not found.`);
    }

    const nextRole = dto.role ?? (existing.role as AdminRole);
    const nextBranchId =
      nextRole === 'CORPORATE_ADMIN'
        ? null
        : dto.branchId !== undefined
        ? dto.branchId
        : existing.branchId;

    if (nextRole === 'BRANCH_MANAGER' && !nextBranchId) {
      throw new Error('A Branch Manager must be assigned to a specific branch.');
    }

    const data: Record<string, unknown> = {
      displayName: dto.displayName !== undefined ? dto.displayName.trim() : existing.displayName,
      role: nextRole,
      branchId: nextBranchId,
      isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
    };

    if (dto.pin && dto.pin.trim().length > 0) {
      if (dto.pin.trim().length < 4) {
        throw new Error('Admin PIN must be at least 4 digits.');
      }
      data.pinHash = await bcrypt.hash(dto.pin.trim(), 10);
    }

    const updated = await prisma.adminUser.update({
      where: { id },
      data,
      include: { branch: true },
    });

    const result = AdminUserService.toPublic(updated);
    SSEService.broadcast('BRANCH_UPDATED', { action: 'adminUserUpdated', adminUser: result });
    return result;
  }

  /**
   * Deletes an admin user, preventing removal of the last active Corporate Admin.
   */
  public static async delete(id: number): Promise<boolean> {
    const target = await prisma.adminUser.findUnique({ where: { id } });
    if (!target) return false;

    if (target.role === 'CORPORATE_ADMIN') {
      const corpCount = await prisma.adminUser.count({
        where: { role: 'CORPORATE_ADMIN', isActive: true },
      });
      if (corpCount <= 1) {
        throw new Error('Cannot delete the last active Corporate HQ Admin.');
      }
    }

    await prisma.adminUser.delete({ where: { id } });
    SSEService.broadcast('BRANCH_UPDATED', { action: 'adminUserDeleted', adminUserId: id });
    return true;
  }
}
