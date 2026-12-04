import { Request, Response, NextFunction } from 'express';
import { MobileAuthService, MobileAccessTokenPayload } from '../services/mobileAuthService';

/**
 * Augments Express Request with verified employee JWT identity.
 */
export interface AuthenticatedMobileRequest extends Request {
  employeeAuth?: MobileAccessTokenPayload;
}

/**
 * Middleware enforcing valid Employee JWT authentication on all protected /api/v1/mobile/* routes.
 * Supports standard `Authorization: Bearer <token>` header and `?token=` query param for SSE streams.
 */
export function requireEmployeeAuth(
  req: AuthenticatedMobileRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (typeof req.query.token === 'string' && req.query.token.trim().length > 0) {
      // Used specifically by EventSource SSE streams which cannot attach custom headers
      token = req.query.token.trim();
    }

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
      return;
    }

    const payload = MobileAuthService.verifyAccessToken(token);
    req.employeeAuth = payload;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Session expired or invalid token. Please refresh or sign in again.',
    });
  }
}
