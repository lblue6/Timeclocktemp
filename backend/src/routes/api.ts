import { Router } from 'express';
import { EmployeeController } from '../controllers/employeeController';
import { PunchController } from '../controllers/punchController';
import { AuthController } from '../controllers/authController';
import { SettingsController } from '../controllers/settingsController';
import { DeviceController } from '../controllers/deviceController';
import { BranchController } from '../controllers/branchController';
import { AdminUserController } from '../controllers/adminUserController';
import { SSEService } from '../services/sseService';
import { authRateLimiter } from '../middleware/rateLimiter';

const router = Router();

// ==========================================
// 1. Kiosk & Attendance Punch Routes
// ==========================================
router.post('/punches', PunchController.create);
router.get('/punches', PunchController.getAll);
router.put('/punches/:id', PunchController.update);
router.get('/punches/export', PunchController.exportCsv);
router.delete('/punches/:id', PunchController.delete);
router.post('/punches/reset', PunchController.resetHistory);

// ==========================================
// 2. Timecards & Worked Hours Reports (Payroll)
// ==========================================
router.get('/timecards', PunchController.getTimecards);
router.put('/timecards/shift', PunchController.updateShift);
router.get('/timecards/export', PunchController.exportTimecardsCsv);

// ==========================================
// 3. Device Authorization & Security Pairing
// ==========================================
router.post('/devices/verify', DeviceController.verify);
router.post('/devices/register', DeviceController.register);
router.get('/devices', DeviceController.getAll);
router.put('/devices/:id/branch', DeviceController.assignBranch);
router.delete('/devices/:id', DeviceController.revoke);
router.put('/devices/settings', DeviceController.updateSettings);

// ==========================================
// 3.5 Corporate Branches & Onsite Locations
// ==========================================
router.get('/branches', BranchController.getAll);
router.post('/branches', BranchController.create);
router.put('/branches/:id', BranchController.update);
router.delete('/branches/:id', BranchController.delete);

// ==========================================
// 3.6 Role-Based Admin Users (Corporate HQ & Branch Managers)
// ==========================================
router.get('/admin-users', AdminUserController.getAll);
router.post('/admin-users', AdminUserController.create);
router.put('/admin-users/:id', AdminUserController.update);
router.delete('/admin-users/:id', AdminUserController.delete);

// ==========================================
// 4. Authentication & Self-Service PIN Change
// ==========================================
router.post('/auth/change-pin', authRateLimiter, AuthController.changePin);
router.post('/auth/verify-admin', authRateLimiter, AuthController.verifyAdmin);
router.post('/auth/update-admin-pin', authRateLimiter, AuthController.updateAdminPin);

// ==========================================
// 5. Employee Management (CRUD)
// ==========================================
router.get('/employees', EmployeeController.getAll);
router.get('/employees/:id', EmployeeController.getById);
router.post('/employees', EmployeeController.create);
router.put('/employees/:id', EmployeeController.update);
router.delete('/employees/:id', EmployeeController.delete);
router.post('/employees/:id/reset-pin', EmployeeController.resetPin);

// ==========================================
// 6. System Settings
// ==========================================
router.get('/settings', SettingsController.get);
router.put('/settings', SettingsController.update);

// ==========================================
// 7. Real-Time Server-Sent Events (SSE) Stream
// ==========================================
router.get('/events', (req, res) => {
  SSEService.addClient(req, res);
});

export default router;
