import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { prisma } from '../config/database';
import { EmployeeService } from './employeeService';
import { EmployeePublic } from '../types';

export interface MobileAccessTokenPayload {
  sub: string;
  employeeId: number;
  badgeNumber: string;
  role: 'EMPLOYEE';
  type: 'access';
}

export interface MobileAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  employee: EmployeePublic;
}

/**
 * Service managing Mobile PWA authentication using short-lived JWT Access Tokens
 * and SHA-256 hashed Refresh Tokens with automatic rotation and replay detection.
 */
export class MobileAuthService {
  private static getAccessSecret(): string {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.length < 32) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_ACCESS_SECRET must be set (>= 32 chars) in production.');
      }
      return 'dev_fallback_access_secret_do_not_use_in_production_32chars';
    }
    return secret;
  }

  private static getAccessExpiresIn(): string {
    return process.env.JWT_ACCESS_EXPIRES_IN || '15m';
  }

  private static getRefreshTtlDays(): number {
    const raw = process.env.JWT_REFRESH_EXPIRES_IN || '30d';
    const match = raw.match(/^(\d+)d$/i);
    return match ? Math.max(1, parseInt(match[1], 10)) : 30;
  }

  /**
   * Computes a deterministic SHA-256 hex hash so raw refresh tokens are never stored in PostgreSQL.
   */
  private static hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  /**
   * Signs a short-lived JWT access token scoped strictly to one employee.
   */
  private static signAccessToken(employeeId: number, badgeNumber: string): string {
    const payload: MobileAccessTokenPayload = {
      sub: String(employeeId),
      employeeId,
      badgeNumber,
      role: 'EMPLOYEE',
      type: 'access',
    };

    const options: SignOptions = {
      expiresIn: MobileAuthService.getAccessExpiresIn() as SignOptions['expiresIn'],
      issuer: 'timeclock-surestaff-api',
      audience: 'surestaff-mobile-pwa',
    };

    return jwt.sign(payload, MobileAuthService.getAccessSecret(), options);
  }

  /**
   * Verifies an incoming JWT access token and returns its typed payload.
   */
  public static verifyAccessToken(token: string): MobileAccessTokenPayload {
    const decoded = jwt.verify(token, MobileAuthService.getAccessSecret(), {
      issuer: 'timeclock-surestaff-api',
      audience: 'surestaff-mobile-pwa',
    }) as MobileAccessTokenPayload;

    if (!decoded || decoded.type !== 'access' || typeof decoded.employeeId !== 'number') {
      throw new Error('Invalid access token payload.');
    }

    return decoded;
  }

  /**
   * Authenticates an employee using Badge Number + PIN and issues Access + Refresh tokens.
   */
  public static async login(
    badgeNumber: string,
    pin: string,
    meta: { deviceInfo?: string; ipAddress?: string; language?: 'en' | 'es' | 'fr' }
  ): Promise<MobileAuthSession> {
    const employee = await EmployeeService.verifyCredentials(badgeNumber, pin, meta.language || 'en');

    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = MobileAuthService.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + MobileAuthService.getRefreshTtlDays() * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.refreshToken.create({
        data: {
          employeeId: employee.id,
          tokenHash,
          deviceInfo: meta.deviceInfo?.slice(0, 255) || null,
          ipAddress: meta.ipAddress?.slice(0, 64) || null,
          expiresAt,
        },
      }),
      prisma.employee.update({
        where: { id: employee.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    const accessToken = MobileAuthService.signAccessToken(employee.id, employee.badgeNumber);
    const publicProfile = await EmployeeService.getById(employee.id);
    if (!publicProfile) {
      throw new Error('Failed to load employee profile after login.');
    }

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: MobileAuthService.getAccessExpiresIn(),
      employee: publicProfile,
    };
  }

  /**
   * Rotates a valid Refresh Token for a fresh Access + Refresh token pair.
   * Detects reuse of already-revoked tokens and revokes all employee sessions as a precaution.
   */
  public static async refresh(
    rawRefreshToken: string,
    meta: { deviceInfo?: string; ipAddress?: string }
  ): Promise<MobileAuthSession> {
    const tokenHash = MobileAuthService.hashToken(rawRefreshToken);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { employee: true },
    });

    if (!stored) {
      throw new Error('Invalid refresh token.');
    }

    // Reuse detection: if an already revoked token is presented, revoke all active sessions
    if (stored.revokedAt !== null) {
      await prisma.refreshToken.updateMany({
        where: { employeeId: stored.employeeId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new Error('Refresh token reuse detected. All sessions have been revoked for security.');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new Error('Refresh token has expired. Please sign in again.');
    }

    if (!stored.employee.isActive) {
      throw new Error('Employee account is inactive.');
    }

    const newRawRefreshToken = crypto.randomBytes(48).toString('hex');
    const newTokenHash = MobileAuthService.hashToken(newRawRefreshToken);
    const newExpiresAt = new Date(Date.now() + MobileAuthService.getRefreshTtlDays() * 24 * 60 * 60 * 1000);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      }),
      prisma.refreshToken.create({
        data: {
          employeeId: stored.employeeId,
          tokenHash: newTokenHash,
          deviceInfo: meta.deviceInfo?.slice(0, 255) || stored.deviceInfo,
          ipAddress: meta.ipAddress?.slice(0, 64) || stored.ipAddress,
          expiresAt: newExpiresAt,
        },
      }),
    ]);

    const accessToken = MobileAuthService.signAccessToken(stored.employee.id, stored.employee.badgeNumber);
    const publicProfile = await EmployeeService.getById(stored.employee.id);
    if (!publicProfile) {
      throw new Error('Employee not found.');
    }

    return {
      accessToken,
      refreshToken: newRawRefreshToken,
      expiresIn: MobileAuthService.getAccessExpiresIn(),
      employee: publicProfile,
    };
  }

  /**
   * Revokes a single refresh token on explicit logout.
   */
  public static async logout(rawRefreshToken: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = MobileAuthService.hashToken(rawRefreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Revokes all active mobile sessions for an employee (e.g. after PIN change).
   */
  public static async revokeAllSessions(employeeId: number): Promise<void> {
    await prisma.refreshToken.updateMany({
      where: { employeeId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
