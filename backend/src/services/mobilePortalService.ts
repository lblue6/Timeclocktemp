import { prisma } from '../config/database';
import { EmployeeService } from './employeeService';
import { PunchService } from './punchService';
import { SettingsService } from './settingsService';
import { formatLocalDate, getWeekRange } from '../utils/dateUtils';
import { EmployeePublic, Punch, TimecardShift } from '../types';

export interface MobileDashboardData {
  companyName: string;
  employee: EmployeePublic;
  currentStatus: 'WORKING' | 'COMPLETED_TODAY' | 'LATE' | 'VACATION' | 'OFF_SHIFT';
  todayShift: TimecardShift | null;
  shiftSchedule: {
    weekdayStart: string;
    weekdayEnd: string;
    saturdayStart: string;
    saturdayEnd: string;
  };
  weeklySummary: {
    weekStart: string;
    weekEnd: string;
    regularHours: number;
    overtimeHours: number;
    totalHours: number;
    goalHours: number;
    progressPercent: number;
    completedShifts: number;
    onTimeRate: number;
    estimatedGrossPay: number | null;
  };
  recentPunches: Punch[];
}

export interface MobileTimesheetData {
  weekStart: string;
  weekEnd: string;
  shifts: TimecardShift[];
  summary: {
    regularHours: number;
    overtimeHours: number;
    totalHours: number;
    completedShiftsCount: number;
    inProgressCount: number;
  };
}

export interface MobilePayHistoryItem {
  id: string;
  periodStart: string;
  periodEnd: string;
  status: 'OPEN' | 'APPROVED' | 'PAID' | 'ESTIMATED';
  isEstimated: boolean;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  hourlyRate: number | null;
  overtimeRate: number | null;
  grossPay: number | null;
  paidAt: string | null;
  notes?: string | null;
}

export interface MobileProfileUpdateDTO {
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  emergencyContact?: string | null;
}

/**
 * Service powering the authenticated Employee Mobile PWA portal.
 * Every query is strictly scoped to the verified JWT employeeId.
 */
export class MobilePortalService {
  private static readonly WEEKLY_REGULAR_CAP = 40;
  private static readonly WEEKLY_GOAL_HOURS = 50;
  private static readonly LEGACY_DEFAULT_DEPARTMENTS = new Set(['temporary staff', 'general']);

  /**
   * Resolves the Client Company name displayed in the mobile header & profile.
   * Uses the employee's assigned Client Company (`department` column) when explicitly set,
   * falling back to the global system `companyName` setting for legacy/unassigned records.
   */
  private static resolveClientCompany(
    employeeDepartment: string | null | undefined,
    fallbackCompanyName: string
  ): string {
    const trimmed = employeeDepartment?.trim();
    if (trimmed && !MobilePortalService.LEGACY_DEFAULT_DEPARTMENTS.has(trimmed.toLowerCase())) {
      return trimmed;
    }
    return fallbackCompanyName;
  }

  /**
   * Splits total weekly worked hours into Regular (<= 40h) and Overtime (> 40h).
   */
  private static splitRegularAndOvertime(totalHours: number): {
    regularHours: number;
    overtimeHours: number;
  } {
    const regularHours = parseFloat(Math.min(MobilePortalService.WEEKLY_REGULAR_CAP, totalHours).toFixed(2));
    const overtimeHours = parseFloat(Math.max(0, totalHours - MobilePortalService.WEEKLY_REGULAR_CAP).toFixed(2));
    return { regularHours, overtimeHours };
  }

  /**
   * Estimates gross pay when employee hourlyRate is configured.
   */
  private static calculateGrossPay(
    regularHours: number,
    overtimeHours: number,
    hourlyRate?: number | null,
    overtimeRate?: number | null
  ): number | null {
    if (!hourlyRate || hourlyRate <= 0) return null;
    const effectiveOtRate = overtimeRate && overtimeRate > 0 ? overtimeRate : hourlyRate * 1.5;
    return parseFloat((regularHours * hourlyRate + overtimeHours * effectiveOtRate).toFixed(2));
  }

  /**
   * Builds the Mobile Dashboard payload (live status, weekly progress, and recent punches).
   */
  public static async getDashboard(employeeId: number): Promise<MobileDashboardData> {
    const todayDateStr = formatLocalDate(new Date());
    const currentWeek = getWeekRange(todayDateStr);

    const [employee, settings, todayReport, weekReport, recentPunchQuery] = await Promise.all([
      EmployeeService.getById(employeeId),
      SettingsService.getSettings(),
      PunchService.getTimecards({ employeeId, date: todayDateStr }),
      PunchService.getTimecards({
        employeeId,
        startDate: currentWeek.weekStart,
        endDate: currentWeek.weekEnd,
      }),
      PunchService.getPunches({ employeeId, limit: 5, offset: 0 }),
    ]);

    if (!employee) {
      throw new Error('Employee account not found.');
    }

    const todayShift = todayReport.shifts[0] || null;
    let currentStatus: MobileDashboardData['currentStatus'] = 'OFF_SHIFT';
    if (todayShift) {
      if (todayShift.status === 'IN_PROGRESS') currentStatus = 'WORKING';
      else if (todayShift.status === 'LATE' && !todayShift.clockOutTime) currentStatus = 'LATE';
      else if (todayShift.status === 'VACATION') currentStatus = 'VACATION';
      else if (todayShift.status === 'COMPLETED' || (todayShift.status === 'LATE' && todayShift.clockOutTime)) {
        currentStatus = 'COMPLETED_TODAY';
      }
    }

    const { regularHours, overtimeHours } = MobilePortalService.splitRegularAndOvertime(weekReport.totalHours);
    const progressPercent = Math.min(
      100,
      Math.round((weekReport.totalHours / MobilePortalService.WEEKLY_GOAL_HOURS) * 100)
    );

    const attendedShifts = weekReport.shifts.filter((s) => s.status !== 'OFF' && s.status !== 'VACATION');
    const lateShifts = attendedShifts.filter((s) => s.status === 'LATE');
    const onTimeRate =
      attendedShifts.length > 0
        ? Math.round(((attendedShifts.length - lateShifts.length) / attendedShifts.length) * 100)
        : 100;

    const estimatedGrossPay = MobilePortalService.calculateGrossPay(
      regularHours,
      overtimeHours,
      employee.hourlyRate,
      employee.overtimeRate
    );

    return {
      companyName: MobilePortalService.resolveClientCompany(employee.department, settings.companyName),
      employee,
      currentStatus,
      todayShift,
      shiftSchedule: {
        weekdayStart: settings.shiftStartTime,
        weekdayEnd: settings.shiftEndTime,
        saturdayStart: settings.saturdayShiftStartTime,
        saturdayEnd: settings.saturdayShiftEndTime,
      },
      weeklySummary: {
        weekStart: currentWeek.weekStart,
        weekEnd: currentWeek.weekEnd,
        regularHours,
        overtimeHours,
        totalHours: weekReport.totalHours,
        goalHours: MobilePortalService.WEEKLY_GOAL_HOURS,
        progressPercent,
        completedShifts: weekReport.completedShiftsCount,
        onTimeRate,
        estimatedGrossPay,
      },
      recentPunches: recentPunchQuery.punches,
    };
  }

  /**
   * Returns an employee's timesheet shifts for a specific week or custom date range.
   */
  public static async getTimesheets(
    employeeId: number,
    filters: { week?: string; startDate?: string; endDate?: string }
  ): Promise<MobileTimesheetData> {
    let startDate = filters.startDate;
    let endDate = filters.endDate;

    if (!startDate || !endDate) {
      const refDate = filters.week || formatLocalDate(new Date());
      const range = getWeekRange(refDate);
      startDate = range.weekStart;
      endDate = range.weekEnd;
    }

    const report = await PunchService.getTimecards({
      employeeId,
      startDate,
      endDate,
    });

    const { regularHours, overtimeHours } = MobilePortalService.splitRegularAndOvertime(report.totalHours);

    return {
      weekStart: startDate,
      weekEnd: endDate,
      shifts: report.shifts,
      summary: {
        regularHours,
        overtimeHours,
        totalHours: report.totalHours,
        completedShiftsCount: report.completedShiftsCount,
        inProgressCount: report.inProgressCount,
      },
    };
  }

  /**
   * Returns official Pay Stubs from PostgreSQL, or falls back to estimated weekly summaries
   * computed from the employee's last 4 weeks of recorded timecards when no stubs are published yet.
   */
  public static async getPayHistory(employeeId: number): Promise<{
    items: MobilePayHistoryItem[];
    ytdSummary: {
      totalHours: number;
      regularHours: number;
      overtimeHours: number;
      totalGrossPay: number | null;
    };
  }> {
    const [employee, officialStubs] = await Promise.all([
      EmployeeService.getById(employeeId),
      prisma.payStub.findMany({
        where: { employeeId },
        include: { payPeriod: true },
        orderBy: { payPeriod: { startDate: 'desc' } },
        take: 26,
      }),
    ]);

    if (!employee) {
      throw new Error('Employee not found.');
    }

    let items: MobilePayHistoryItem[] = [];

    if (officialStubs.length > 0) {
      items = officialStubs.map((stub) => {
        const reg = Number(stub.regularHours);
        const ot = Number(stub.overtimeHours);
        return {
          id: `stub-${stub.id}`,
          periodStart: stub.payPeriod.startDate,
          periodEnd: stub.payPeriod.endDate,
          status: stub.payPeriod.status as 'OPEN' | 'APPROVED' | 'PAID',
          isEstimated: false,
          regularHours: reg,
          overtimeHours: ot,
          totalHours: parseFloat((reg + ot).toFixed(2)),
          hourlyRate: Number(stub.hourlyRate),
          overtimeRate: Number(stub.overtimeRate),
          grossPay: Number(stub.grossPay),
          paidAt: stub.payPeriod.paidAt ? stub.payPeriod.paidAt.toISOString() : null,
          notes: stub.notes,
        };
      });
    } else {
      // Build 4-week estimated rolling history from live timecards
      const now = new Date();
      const weekPromises = [0, 1, 2, 3].map(async (weeksAgo) => {
        const ref = new Date(now.getTime() - weeksAgo * 7 * 24 * 60 * 60 * 1000);
        const range = getWeekRange(formatLocalDate(ref));
        const report = await PunchService.getTimecards({
          employeeId,
          startDate: range.weekStart,
          endDate: range.weekEnd,
        });

        const { regularHours, overtimeHours } = MobilePortalService.splitRegularAndOvertime(report.totalHours);
        const grossPay = MobilePortalService.calculateGrossPay(
          regularHours,
          overtimeHours,
          employee.hourlyRate,
          employee.overtimeRate
        );

        return {
          id: `est-${range.weekStart}`,
          periodStart: range.weekStart,
          periodEnd: range.weekEnd,
          status: (weeksAgo === 0 ? 'OPEN' : 'ESTIMATED') as 'OPEN' | 'ESTIMATED',
          isEstimated: true,
          regularHours,
          overtimeHours,
          totalHours: report.totalHours,
          hourlyRate: employee.hourlyRate ?? null,
          overtimeRate:
            employee.overtimeRate ?? (employee.hourlyRate ? parseFloat((employee.hourlyRate * 1.5).toFixed(2)) : null),
          grossPay,
          paidAt: null,
          notes: weeksAgo === 0 ? 'Current active pay week (in progress)' : 'Estimated from recorded timecards',
        };
      });

      items = await Promise.all(weekPromises);
    }

    const totalRegular = parseFloat(items.reduce((acc, i) => acc + i.regularHours, 0).toFixed(2));
    const totalOvertime = parseFloat(items.reduce((acc, i) => acc + i.overtimeHours, 0).toFixed(2));
    const totalHours = parseFloat((totalRegular + totalOvertime).toFixed(2));
    const hasPayValues = items.some((i) => i.grossPay !== null);
    const totalGrossPay = hasPayValues
      ? parseFloat(items.reduce((acc, i) => acc + (i.grossPay || 0), 0).toFixed(2))
      : null;

    return {
      items,
      ytdSummary: {
        totalHours,
        regularHours: totalRegular,
        overtimeHours: totalOvertime,
        totalGrossPay,
      },
    };
  }

  /**
   * Returns the authenticated employee's full profile with company metadata.
   */
  public static async getProfile(employeeId: number): Promise<{
    companyName: string;
    allowSelfPinChange: boolean;
    employee: EmployeePublic;
  }> {
    const [employee, settings] = await Promise.all([
      EmployeeService.getById(employeeId),
      SettingsService.getSettings(),
    ]);

    if (!employee) {
      throw new Error('Employee not found.');
    }

    return {
      companyName: MobilePortalService.resolveClientCompany(employee.department, settings.companyName),
      allowSelfPinChange: settings.allowSelfPinChange,
      employee,
    };
  }

  /**
   * Allows an employee to update ONLY safe self-service contact fields.
   */
  public static async updateProfile(
    employeeId: number,
    dto: MobileProfileUpdateDTO
  ): Promise<EmployeePublic> {
    return EmployeeService.update(employeeId, {
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      avatarUrl: dto.avatarUrl,
      emergencyContact: dto.emergencyContact,
    });
  }
}
