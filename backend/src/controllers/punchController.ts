import { Request, Response, NextFunction } from 'express';
import { PunchService } from '../services/punchService';
import { EmployeeService } from '../services/employeeService';
import { CreatePunchDTO, UpdatePunchDTO, UpdateShiftDTO } from '../types';
import { getWeekRange } from '../utils/dateUtils';

/**
 * Controller handling Time Clock punches, Sign In/Out, history queries, and Timecard payroll exports.
 */
export class PunchController {
  public static create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { badgeNumber, pin, punchType, notes, language, branchId, workArea } = req.body;
      const deviceId = (req.headers['x-device-id'] as string) || undefined;
      const lang = (language as 'en' | 'es' | 'fr') || 'en';

      if (!badgeNumber || !pin) {
        let msg = 'Both Badge Number and PIN Number are required.';
        if (lang === 'es') msg = 'Por favor ingrese tanto el Número de Tarjeta como el PIN.';
        if (lang === 'fr') msg = 'Veuillez entrer le numéro de badge et le PIN.';
        res.status(400).json({ success: false, message: msg });
        return;
      }

      const dto: CreatePunchDTO = {
        badgeNumber: String(badgeNumber),
        pin: String(pin),
        punchType,
        deviceId,
        branchId: branchId ? parseInt(String(branchId), 10) : undefined,
        workArea: workArea ? String(workArea) : undefined,
        notes,
        language: lang,
      };

      const result = await PunchService.createPunch(dto);

      let message = `You have successfully created a punch at ${result.formattedTime}`;
      if (result.punchType === 'IN') {
        if (lang === 'es') message = `Entrada registrada exitosamente a las ${result.formattedTime}`;
        else if (lang === 'fr') message = `Entrée enregistrée avec succès à ${result.formattedTime}`;
        else message = `Sign In recorded successfully at ${result.formattedTime}`;
      } else if (result.punchType === 'OUT') {
        if (lang === 'es') {
          message = result.shiftDuration
            ? `Salida registrada a las ${result.formattedTime} (${result.shiftDuration} trabajadas)`
            : `Salida registrada a las ${result.formattedTime}`;
        } else if (lang === 'fr') {
          message = result.shiftDuration
            ? `Sortie enregistrée à ${result.formattedTime} (${result.shiftDuration} travaillées)`
            : `Sortie enregistrée à ${result.formattedTime}`;
        } else {
          message = result.shiftDuration
            ? `Sign Out recorded at ${result.formattedTime} (${result.shiftDuration} worked)`
            : `Sign Out recorded at ${result.formattedTime}`;
        }
      }

      res.status(201).json({
        success: true,
        data: result.punch,
        employeeName: result.employeeName,
        formattedTime: result.formattedTime,
        punchType: result.punchType,
        shiftDuration: result.shiftDuration,
        message,
      });
    } catch (error: any) {
      next(error);
    }
  };

  public static getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const employeeId = req.query.employeeId ? parseInt(req.query.employeeId as string, 10) : undefined;
      const badgeNumber = req.query.badgeNumber as string | undefined;
      const date = req.query.date as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;

      const result = await PunchService.getPunches({
        employeeId,
        badgeNumber,
        date,
        startDate,
        endDate,
        limit,
        offset,
      });

      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  };

  public static getTimecards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const employeeId = req.query.employeeId ? parseInt(req.query.employeeId as string, 10) : undefined;
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string, 10) : undefined;
      const workArea = req.query.workArea as string | undefined;
      const date = req.query.date as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      const report = await PunchService.getTimecards({
        employeeId,
        branchId: branchId && !isNaN(branchId) ? branchId : undefined,
        workArea,
        date,
        startDate,
        endDate,
      });
      res.json({ success: true, data: report });
    } catch (error) {
      next(error);
    }
  };

  public static exportTimecardsCsv = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const employeeId = req.query.employeeId ? parseInt(req.query.employeeId as string, 10) : undefined;
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string, 10) : undefined;
      const workArea = req.query.workArea as string | undefined;
      const date = req.query.date as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      const csvData = await PunchService.exportTimecardsCsv({
        employeeId,
        branchId: branchId && !isNaN(branchId) ? branchId : undefined,
        workArea,
        date,
        startDate,
        endDate,
      });

      let filenameDates: string;
      if (startDate && endDate) {
        filenameDates = `${startDate}_to_${endDate}`;
      } else {
        const { weekStart, weekEnd } = getWeekRange(date || startDate);
        filenameDates = `${weekStart}_to_${weekEnd}`;
      }

      let empSuffix = '';
      if (employeeId) {
        const emp = await EmployeeService.getById(employeeId);
        if (emp) {
          const safeName = `${emp.firstName}_${emp.lastName}`.replace(/[^a-zA-Z0-9_-]/g, '_');
          empSuffix = `_${safeName}`;
        } else {
          empSuffix = `_emp_${employeeId}`;
        }
      } else {
        empSuffix = '_all_employees';
      }

      const filename = `surestaff_timecards${empSuffix}_${filenameDates}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csvData);
    } catch (error) {
      next(error);
    }
  };

  public static exportCsv = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const employeeId = req.query.employeeId ? parseInt(req.query.employeeId as string, 10) : undefined;
      const date = req.query.date as string | undefined;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      const csvData = await PunchService.exportToCsv({ employeeId, date, startDate, endDate });

      let filenameDates: string;
      if (startDate && endDate) {
        filenameDates = `${startDate}_to_${endDate}`;
      } else {
        const { weekStart, weekEnd } = getWeekRange(date || startDate);
        filenameDates = `${weekStart}_to_${weekEnd}`;
      }

      const empSuffix = employeeId ? `_emp_${employeeId}` : '';
      const filename = `punches${empSuffix}_${filenameDates}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csvData);
    } catch (error) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid punch record ID.' });
        return;
      }

      const { employeeId, badgeNumber, punchType, punchedAt, notes } = req.body;
      const dto: UpdatePunchDTO = {
        employeeId: employeeId ? parseInt(employeeId, 10) : undefined,
        badgeNumber,
        punchType,
        punchedAt,
        notes,
      };

      const updatedPunch = await PunchService.updatePunch(id, dto);
      res.json({
        success: true,
        data: updatedPunch,
        message: `Punch record #${id} updated successfully.`,
      });
    } catch (error: any) {
      next(error);
    }
  };

  public static updateShift = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { employeeId, date, clockInTime, clockOutTime, status, branchId, workArea, notes } = req.body;
      if (!employeeId || !date) {
        res.status(400).json({ success: false, message: 'Employee ID and date are required to update shift.' });
        return;
      }

      const parsedBranchId =
        branchId === undefined
          ? undefined
          : branchId === null || branchId === ''
          ? null
          : parseInt(String(branchId), 10);

      const dto: UpdateShiftDTO = {
        employeeId: parseInt(employeeId, 10),
        date: String(date),
        clockInTime: clockInTime !== undefined ? clockInTime : undefined,
        clockOutTime: clockOutTime !== undefined ? clockOutTime : undefined,
        status: status !== undefined ? status : undefined,
        branchId: parsedBranchId,
        workArea: workArea !== undefined ? (workArea ? String(workArea).trim() : null) : undefined,
        notes: notes !== undefined ? notes : undefined,
      };

      const updatedShift = await PunchService.updateShift(dto);
      res.json({
        success: true,
        data: updatedShift,
        message: `Shift for ${updatedShift.employeeName} on ${updatedShift.date} updated successfully.`,
      });
    } catch (error: any) {
      next(error);
    }
  };

  public static delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid punch record ID.' });
        return;
      }

      const deleted = await PunchService.deletePunch(id);
      if (!deleted) {
        res.status(404).json({ success: false, message: 'Punch record not found.' });
        return;
      }

      res.json({ success: true, message: 'Punch record deleted successfully.' });
    } catch (error: any) {
      next(error);
    }
  };

  public static resetHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await PunchService.resetAllPunches();
      res.json({
        success: true,
        message: `Time clock history reset successfully (${result.deletedCount} punches cleared). New payroll cycle started at ${result.resetAt}.`,
        data: result,
      });
    } catch (error: any) {
      next(error);
    }
  };
}
