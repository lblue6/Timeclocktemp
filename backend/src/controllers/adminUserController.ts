import { Request, Response, NextFunction } from 'express';
import { AdminUserService } from '../services/adminUserService';
import { AdminRole, CreateAdminUserDTO, UpdateAdminUserDTO } from '../types';

/**
 * Controller handling Role-Based Admin User (Corporate HQ & Branch Manager) endpoints.
 */
export class AdminUserController {
  public static getAll = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const users = await AdminUserService.getAll();
      res.json({ success: true, data: users });
    } catch (error) {
      next(error);
    }
  };

  public static create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { username, displayName, pin, role, branchId, isActive } = req.body;
      if (!username || !displayName || !pin) {
        res.status(400).json({
          success: false,
          message: 'Username, display name, and PIN are required.',
        });
        return;
      }

      const dto: CreateAdminUserDTO = {
        username: String(username),
        displayName: String(displayName),
        pin: String(pin),
        role: (role as AdminRole) || 'BRANCH_MANAGER',
        branchId: branchId ? parseInt(String(branchId), 10) : null,
        isActive,
      };

      const user = await AdminUserService.create(dto);
      res.status(201).json({ success: true, data: user, message: 'Admin user created successfully.' });
    } catch (error) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid admin user ID.' });
        return;
      }

      const { displayName, pin, role, branchId, isActive } = req.body;
      const dto: UpdateAdminUserDTO = {
        displayName,
        pin,
        role,
        branchId:
          branchId === undefined
            ? undefined
            : branchId === null || branchId === ''
            ? null
            : parseInt(String(branchId), 10),
        isActive,
      };

      const user = await AdminUserService.update(id, dto);
      res.json({ success: true, data: user, message: 'Admin user updated successfully.' });
    } catch (error) {
      next(error);
    }
  };

  public static delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid admin user ID.' });
        return;
      }

      const deleted = await AdminUserService.delete(id);
      if (!deleted) {
        res.status(404).json({ success: false, message: 'Admin user not found.' });
        return;
      }

      res.json({ success: true, message: 'Admin user deleted successfully.' });
    } catch (error) {
      next(error);
    }
  };
}
