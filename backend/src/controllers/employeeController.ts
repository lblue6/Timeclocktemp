import { Request, Response, NextFunction } from 'express';
import { EmployeeService } from '../services/employeeService';
import { CreateEmployeeDTO, UpdateEmployeeDTO } from '../types';

/**
 * Controller handling Employee Management REST endpoints.
 */
export class EmployeeController {
  public static getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const search = req.query.search as string | undefined;
      const activeOnly = req.query.activeOnly === 'true';
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string, 10) : undefined;
      const employees = await EmployeeService.getAll(search, activeOnly, isNaN(branchId as number) ? undefined : branchId);
      res.json({ success: true, data: employees });
    } catch (error) {
      next(error);
    }
  };

  public static getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid employee ID format.' });
        return;
      }
      const employee = await EmployeeService.getById(id);
      if (!employee) {
        res.status(404).json({ success: false, message: 'Employee not found.' });
        return;
      }
      res.json({ success: true, data: employee });
    } catch (error) {
      next(error);
    }
  };

  public static create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        badgeNumber,
        pin,
        firstName,
        lastName,
        department,
        industry,
        role,
        workArea,
        homeBranchId,
        isActive,
        email,
        phone,
        hourlyRate,
        overtimeRate,
        hireDate,
        emergencyContact,
      } = req.body;

      if (!badgeNumber || !pin || !firstName || !lastName) {
        res.status(400).json({
          success: false,
          message: 'Badge Number, PIN, First Name, and Last Name are required.',
        });
        return;
      }

      if (String(pin).trim().length < 4) {
        res.status(400).json({
          success: false,
          message: 'PIN must be at least 4 digits.',
        });
        return;
      }

      const dto: CreateEmployeeDTO = {
        badgeNumber: String(badgeNumber),
        pin: String(pin),
        firstName: String(firstName),
        lastName: String(lastName),
        department,
        industry,
        role,
        workArea,
        homeBranchId,
        isActive,
        email,
        phone,
        hourlyRate,
        overtimeRate,
        hireDate,
        emergencyContact,
      };

      const employee = await EmployeeService.create(dto);
      res.status(201).json({ success: true, data: employee, message: 'Employee created successfully.' });
    } catch (error: any) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid employee ID.' });
        return;
      }

      const dto: UpdateEmployeeDTO = req.body;
      const employee = await EmployeeService.update(id, dto);
      res.json({ success: true, data: employee, message: 'Employee updated successfully.' });
    } catch (error: any) {
      next(error);
    }
  };

  public static delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid employee ID.' });
        return;
      }

      const deleted = await EmployeeService.delete(id);
      if (!deleted) {
        res.status(404).json({ success: false, message: 'Employee not found.' });
        return;
      }

      res.json({ success: true, message: 'Employee deleted successfully.' });
    } catch (error: any) {
      next(error);
    }
  };

  public static resetPin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      const { newPin } = req.body;

      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid employee ID.' });
        return;
      }

      if (!newPin || String(newPin).trim().length < 4) {
        res.status(400).json({ success: false, message: 'New PIN must be at least 4 digits.' });
        return;
      }

      const updated = await EmployeeService.adminResetPin(id, String(newPin));
      if (!updated) {
        res.status(404).json({ success: false, message: 'Employee not found.' });
        return;
      }

      res.json({ success: true, message: 'PIN reset successfully.' });
    } catch (error: any) {
      next(error);
    }
  };
}
