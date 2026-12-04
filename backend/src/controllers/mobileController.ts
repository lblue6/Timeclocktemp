import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedMobileRequest } from '../middleware/mobileAuthMiddleware';
import { MobileAuthService } from '../services/mobileAuthService';
import { MobilePortalService } from '../services/mobilePortalService';
import { EmployeeService } from '../services/employeeService';
import { SSEService } from '../services/sseService';

const REFRESH_COOKIE_NAME = 'surestaff_rt';

const loginSchema = z.object({
  badgeNumber: z.string().trim().min(1, 'Badge Number is required.').max(32),
  pin: z.string().trim().min(4, 'PIN must be at least 4 digits.').max(16),
  language: z.enum(['en', 'es', 'fr']).optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().trim().min(16).optional(),
});

const changePinSchema = z.object({
  currentPin: z.string().trim().min(4, 'Current PIN is required.'),
  newPin: z.string().trim().min(4, 'New PIN must be at least 4 digits.').max(16),
  verifyPin: z.string().trim().min(4, 'Verify PIN is required.'),
});

const updateProfileSchema = z.object({
  email: z.string().trim().email('Invalid email address.').nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  address: z.string().trim().max(250).nullable().optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(350000, 'Profile picture is too large. Please choose a smaller image.')
    .refine(
      (val) => val.startsWith('data:image/') || val.startsWith('https://') || val.startsWith('http://'),
      'Invalid profile picture format.'
    )
    .nullable()
    .optional(),
  emergencyContact: z.string().trim().max(600).nullable().optional(),
});

const dateQuerySchema = z.object({
  week: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid week date format (expected YYYY-MM-DD).')
    .optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid startDate format (expected YYYY-MM-DD).')
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid endDate format (expected YYYY-MM-DD).')
    .optional(),
});

/**
 * Sets an HttpOnly refresh token cookie hardened for production HTTPS deployments.
 */
function setRefreshCookie(res: Response, refreshToken: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/v1/mobile/auth',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });
}

/**
 * Clears the HttpOnly refresh token cookie on logout.
 */
function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    path: '/api/v1/mobile/auth',
  });
}

/**
 * Controller handling all versioned Mobile PWA REST endpoints (/api/v1/mobile/*).
 */
export class MobileController {
  /**
   * POST /api/v1/mobile/auth/login
   */
  public static login = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'Invalid login payload.',
        });
        return;
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
      const deviceInfo = req.headers['user-agent'] || '';

      const session = await MobileAuthService.login(parsed.data.badgeNumber, parsed.data.pin, {
        deviceInfo,
        ipAddress,
        language: parsed.data.language,
      });

      setRefreshCookie(res, session.refreshToken);

      res.json({
        success: true,
        data: {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresIn: session.expiresIn,
          employee: session.employee,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * POST /api/v1/mobile/auth/refresh
   */
  public static refresh = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    _next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = refreshSchema.safeParse(req.body || {});
      const rawRefreshToken =
        (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
        (parsed.success ? parsed.data.refreshToken : undefined);

      if (!rawRefreshToken) {
        res.status(401).json({ success: false, message: 'Refresh token is missing.' });
        return;
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
      const deviceInfo = req.headers['user-agent'] || '';

      const session = await MobileAuthService.refresh(rawRefreshToken, {
        deviceInfo,
        ipAddress,
      });

      setRefreshCookie(res, session.refreshToken);

      res.json({
        success: true,
        data: {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          expiresIn: session.expiresIn,
          employee: session.employee,
        },
      });
    } catch (error: any) {
      clearRefreshCookie(res);
      res.status(401).json({
        success: false,
        message: error?.message || 'Unable to refresh session. Please sign in again.',
      });
    }
  };

  /**
   * POST /api/v1/mobile/auth/logout
   */
  public static logout = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const rawRefreshToken =
        (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
        (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

      if (rawRefreshToken) {
        await MobileAuthService.logout(rawRefreshToken);
      }
      clearRefreshCookie(res);

      res.json({ success: true, message: 'Logged out successfully.' });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/mobile/dashboard
   */
  public static getDashboard = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const employeeId = req.employeeAuth!.employeeId;
      const data = await MobilePortalService.getDashboard(employeeId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/mobile/timesheets
   */
  public static getTimesheets = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = dateQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'Invalid date query parameters.',
        });
        return;
      }

      const employeeId = req.employeeAuth!.employeeId;
      const data = await MobilePortalService.getTimesheets(employeeId, parsed.data);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/mobile/pay-history
   */
  public static getPayHistory = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const employeeId = req.employeeAuth!.employeeId;
      const data = await MobilePortalService.getPayHistory(employeeId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/mobile/profile
   */
  public static getProfile = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const employeeId = req.employeeAuth!.employeeId;
      const data = await MobilePortalService.getProfile(employeeId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/v1/mobile/profile
   */
  public static updateProfile = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'Invalid profile data.',
        });
        return;
      }

      const employeeId = req.employeeAuth!.employeeId;
      const updated = await MobilePortalService.updateProfile(employeeId, parsed.data);
      res.json({
        success: true,
        data: updated,
        message: 'Profile updated successfully.',
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * PUT /api/v1/mobile/profile/pin
   */
  public static changePin = async (
    req: AuthenticatedMobileRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const parsed = changePinSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: parsed.error.issues[0]?.message || 'Invalid PIN payload.',
        });
        return;
      }

      if (parsed.data.newPin !== parsed.data.verifyPin) {
        res.status(400).json({
          success: false,
          message: 'New PIN and Verify PIN do not match.',
        });
        return;
      }

      const { employeeId, badgeNumber } = req.employeeAuth!;
      await EmployeeService.changePin(badgeNumber, parsed.data.currentPin, parsed.data.newPin);
      // Revoke all previous refresh tokens on other devices after PIN change
      await MobileAuthService.revokeAllSessions(employeeId);

      res.json({
        success: true,
        message: 'PIN updated successfully. Please sign in with your new PIN on other devices.',
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/mobile/events
   * Scoped Server-Sent Events stream delivering real-time kiosk punches only for this employee.
   */
  public static streamEvents = (req: AuthenticatedMobileRequest, res: Response): void => {
    const employeeId = req.employeeAuth!.employeeId;
    SSEService.addEmployeeClient(req, res, employeeId);
  };
}
