import { Request, Response, NextFunction } from 'express';
import { BranchService } from '../services/branchService';
import { CreateBranchDTO, UpdateBranchDTO } from '../types';

/**
 * Controller handling Corporate Branch & Onsite Program REST endpoints.
 */
export class BranchController {
  public static getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const activeOnly = req.query.activeOnly === 'true';
      const branches = await BranchService.getAll(activeOnly);
      res.json({ success: true, data: branches });
    } catch (error) {
      next(error);
    }
  };

  public static create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { code, name, type, city, state, address, isActive } = req.body;
      if (!code || !name) {
        res.status(400).json({ success: false, message: 'Branch code and name are required.' });
        return;
      }

      const dto: CreateBranchDTO = {
        code: String(code),
        name: String(name),
        type,
        city,
        state,
        address,
        isActive,
      };

      const branch = await BranchService.create(dto);
      res.status(201).json({ success: true, data: branch, message: 'Branch created successfully.' });
    } catch (error) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid branch ID.' });
        return;
      }

      const dto: UpdateBranchDTO = req.body;
      const branch = await BranchService.update(id, dto);
      res.json({ success: true, data: branch, message: 'Branch updated successfully.' });
    } catch (error) {
      next(error);
    }
  };

  public static delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid branch ID.' });
        return;
      }

      const deleted = await BranchService.delete(id);
      if (!deleted) {
        res.status(404).json({ success: false, message: 'Branch not found.' });
        return;
      }

      res.json({ success: true, message: 'Branch deleted successfully.' });
    } catch (error) {
      next(error);
    }
  };
}
