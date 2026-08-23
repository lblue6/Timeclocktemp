import { Request, Response, NextFunction } from 'express';

/**
 * Centralized error-handling middleware.
 * Ensures consistent and clean JSON error responses across all API endpoints.
 */
export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err.message || err);

  const statusCode = err.statusCode || (err.message && err.message.includes('not found') ? 404 : 400);

  res.status(statusCode).json({
    success: false,
    message: err.message || 'An unexpected internal error occurred.',
  });
}
