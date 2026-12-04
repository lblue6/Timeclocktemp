import { Router } from 'express';
import { MobileController } from '../controllers/mobileController';
import { requireEmployeeAuth } from '../middleware/mobileAuthMiddleware';
import { authRateLimiter } from '../middleware/rateLimiter';

const mobileRouter = Router();

// ==========================================
// 1. Public Mobile Authentication Routes
// ==========================================
mobileRouter.post('/auth/login', authRateLimiter, MobileController.login);
mobileRouter.post('/auth/refresh', authRateLimiter, MobileController.refresh);
mobileRouter.post('/auth/logout', MobileController.logout);

// ==========================================
// 2. Protected Employee-Scoped Portal Routes
// ==========================================
mobileRouter.get('/dashboard', requireEmployeeAuth, MobileController.getDashboard);
mobileRouter.get('/timesheets', requireEmployeeAuth, MobileController.getTimesheets);
mobileRouter.get('/pay-history', requireEmployeeAuth, MobileController.getPayHistory);
mobileRouter.get('/profile', requireEmployeeAuth, MobileController.getProfile);
mobileRouter.put('/profile', requireEmployeeAuth, MobileController.updateProfile);
mobileRouter.put('/profile/pin', requireEmployeeAuth, authRateLimiter, MobileController.changePin);
mobileRouter.get('/events', requireEmployeeAuth, MobileController.streamEvents);

export default mobileRouter;
