import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import {
  CreatePunchDTO,
  UpdatePunchDTO,
  UpdateShiftDTO,
  Punch,
  PunchQueryResult,
  TimecardShift,
  TimecardReportResult,
  PunchType,
  ShiftStatus,
  SystemSettings,
} from '../types';
import { EmployeeService } from './employeeService';
import { DeviceService } from './deviceService';
import { SSEService } from './sseService';
import { SettingsService } from './settingsService';
import {
  formatLocalDate,
  getLocalDayRange,
  getWeekRange,
  getZonedDateParts,
  isFridayInZone,
  isSaturdayInZone,
  applyPunchRounding,
  DEFAULT_TIMEZONE,
} from '../utils/dateUtils';

/**
 * Service managing attendance punch records, automatic Sign In/Out transitions,
 * shift duration tracking (accounting for 30m unpaid lunch on full shifts),
 * and payroll timecard reports backed by PostgreSQL via Prisma ORM.
 */
export class PunchService {
  /**
   * Formats employee display name according to global lastNameOrder setting.
   */
  private static formatEmployeeName(
    firstName: string,
    lastName: string,
    lastNameOrder: boolean
  ): string {
    return lastNameOrder ? `${lastName} ${firstName}` : `${firstName} ${lastName}`;
  }

  /**
   * Evaluates whether a Clock In timestamp is considered "Late":
   * - Monday–Friday: strictly after shiftStartTime (06:00) + signInLateGraceMinutes (5m)
   * - Saturday: strictly after saturdayShiftStartTime (05:00) + signInLateGraceMinutes (5m)
   */
  public static isPunchLate(
    clockInIso: string,
    settings?: Pick<SystemSettings, 'shiftStartTime' | 'saturdayShiftStartTime' | 'signInLateGraceMinutes'>
  ): boolean {
    if (!clockInIso) return false;
    const d = new Date(clockInIso);
    if (isNaN(d.getTime())) return false;

    const parts = getZonedDateParts(d, DEFAULT_TIMEZONE);
    const isSaturday = isSaturdayInZone(d, DEFAULT_TIMEZONE);

    const startStr = isSaturday
      ? settings?.saturdayShiftStartTime || '05:00'
      : settings?.shiftStartTime || '06:00';
    const [startHStr, startMStr] = startStr.split(':');
    const startH = parseInt(startHStr, 10) || (isSaturday ? 5 : 6);
    const startM = parseInt(startMStr, 10) || 0;
    const graceMins = settings?.signInLateGraceMinutes !== undefined ? settings.signInLateGraceMinutes : 5;

    const cutoffSeconds = (startH * 60 + startM + graceMins) * 60;
    const punchSeconds = parts.hour * 3600 + parts.minute * 60 + parts.second;

    return punchSeconds > cutoffSeconds;
  }

  /**
   * Calculates net paid/worked hours from raw duration milliseconds.
   * For standard full-day shifts (>= 6 hours elapsed), deducts 30 minutes (0.5 hr) for unpaid lunch.
   */
  public static calculateWorkedHours(durationMs: number): {
    hoursDecimal: number;
    formattedDuration: string;
  } {
    const rawHours = durationMs / (1000 * 60 * 60);
    const netHours = rawHours >= 6.0 ? Math.max(0, rawHours - 0.5) : rawHours;
    const hoursDecimal = parseFloat(netHours.toFixed(2));

    const totalMinutes = Math.round(netHours * 60);
    const hoursPart = Math.floor(totalMinutes / 60);
    const minsPart = totalMinutes % 60;

    return {
      hoursDecimal,
      formattedDuration: `${hoursPart}h ${minsPart.toString().padStart(2, '0')}m`,
    };
  }

  /**
   * Helper to format elapsed duration in seconds/minutes into localized text.
   */
  public static formatElapsedTime(diffSeconds: number, lang: 'en' | 'es' | 'fr' = 'en'): string {
    const s = Math.max(0, diffSeconds);
    if (s < 60) {
      if (lang === 'es') return `${s} ${s === 1 ? 'segundo' : 'segundos'}`;
      if (lang === 'fr') return `${s} ${s === 1 ? 'seconde' : 'secondes'}`;
      return `${s} ${s === 1 ? 'second' : 'seconds'}`;
    }
    const mins = Math.floor(s / 60);
    if (lang === 'es') return `${mins} ${mins === 1 ? 'minuto' : 'minutos'}`;
    if (lang === 'fr') return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  }

  /**
   * Records a new attendance punch, automatically detecting Sign IN / Sign OUT transitions
   * and calculating worked shift hours.
   */
  public static async createPunch(dto: CreatePunchDTO): Promise<{
    punch: Punch;
    employeeName: string;
    formattedTime: string;
    punchType: PunchType;
    shiftDuration?: string;
  }> {
    const lang = dto.language || 'en';

    // 1. Authenticate employee credentials
    const employee = await EmployeeService.verifyCredentials(dto.badgeNumber, dto.pin, lang);
    const now = new Date();
    const nowIso = now.toISOString();
    const nowTime = now.getTime();
    const { localDateStr: todayDateStr } = getLocalDayRange(now);

    // 2. Fetch employee's latest punch and settings concurrently
    const [lastPunch, thresholdRow, minSignOutRow, settings] = await Promise.all([
      prisma.punch.findFirst({
        where: { employeeId: employee.id },
        orderBy: [{ punchedAt: 'desc' }, { id: 'desc' }],
      }),
      prisma.setting.findUnique({ where: { key: 'duplicate_punch_threshold_seconds' } }),
      prisma.setting.findUnique({ where: { key: 'min_sign_out_threshold_seconds' } }),
      SettingsService.getSettings(),
    ]);

    // 3. Check rapid duplicate punch within cooldown threshold
    const thresholdSeconds = thresholdRow ? parseInt(thresholdRow.value, 10) : 60;
    if (lastPunch) {
      const diffSeconds = Math.floor((nowTime - lastPunch.punchedAt.getTime()) / 1000);
      if (diffSeconds < thresholdSeconds) {
        const timeText = PunchService.formatElapsedTime(diffSeconds, lang);
        if (lang === 'es') throw new Error(`Ya registrado hace ${timeText}.`);
        if (lang === 'fr') throw new Error(`Déjà enregistré il y a ${timeText}.`);
        throw new Error(`Already registered ${timeText} ago.`);
      }
    }

    // 4. Automatic Shift State Detection
    const isCurrentlyClockedIn = !!(lastPunch && lastPunch.punchType === 'IN');
    const punchType: PunchType = dto.punchType || (isCurrentlyClockedIn ? 'OUT' : 'IN');

    // 5. Strict 1 Shift Per Day Rule
    if (punchType === 'IN' && lastPunch && lastPunch.punchType === 'OUT') {
      const lastOutDateStr = formatLocalDate(lastPunch.punchedAt.toISOString());
      if (lastOutDateStr === todayDateStr) {
        if (lang === 'es') {
          throw new Error(
            'Ya ha completado su turno de hoy (Entrada y Salida registradas). Podrá registrar un nuevo turno a partir de las 12:00 AM de mañana.'
          );
        }
        if (lang === 'fr') {
          throw new Error(
            "Vous avez déjà terminé votre quart de travail pour aujourd'hui (Entrée et Sortie enregistrées). Vous pourrez enregistrer un nouveau quart à partir de 00h00 demain."
          );
        }
        throw new Error(
          'You have already completed your shift (Sign In and Sign Out) for today. New punches will be allowed starting tomorrow at 12:00 AM.'
        );
      }
    }

    // 6. Locate matching Clock IN punch when Signing OUT
    const matchingInPunch = isCurrentlyClockedIn
      ? lastPunch
      : await prisma.punch.findFirst({
          where: { employeeId: employee.id, punchType: 'IN' },
          orderBy: [{ punchedAt: 'desc' }, { id: 'desc' }],
        });

    // 7. Enforce 1-Hour Minimum Lock before Sign OUT
    if (punchType === 'OUT' && matchingInPunch) {
      const elapsedSeconds = Math.floor((nowTime - matchingInPunch.punchedAt.getTime()) / 1000);
      const minSignOutThreshold = minSignOutRow ? parseInt(minSignOutRow.value, 10) : 3600;

      if (elapsedSeconds < minSignOutThreshold) {
        const inTimeFormatted = matchingInPunch.punchedAt.toLocaleTimeString('en-US', {
          timeZone: DEFAULT_TIMEZONE,
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        });
        const remainingMinutes = Math.max(1, Math.ceil((minSignOutThreshold - elapsedSeconds) / 60));

        if (lang === 'es') {
          throw new Error(
            `Ya registró Entrada a las ${inTimeFormatted}. La Salida está bloqueada por al menos 1 hora (quedan ${remainingMinutes} min).`
          );
        }
        if (lang === 'fr') {
          throw new Error(
            `Entrée déjà enregistrée à ${inTimeFormatted}. La sortie est verrouillée pendant au moins 1 heure (reste ${remainingMinutes} min).`
          );
        }
        throw new Error(
          `Already Signed In at ${inTimeFormatted}. Sign Out is locked for at least 1 hour (${remainingMinutes} min remaining).`
        );
      }
    }

    // 8. Apply Punch Rounding & Grace Windows
    const roundingResult = applyPunchRounding(now, punchType, settings, DEFAULT_TIMEZONE);
    const effectiveDate = new Date(roundingResult.effectiveIso);
    const effectiveIso = effectiveDate.toISOString();
    const rawIso = nowIso;

    let shiftDuration: string | undefined;
    let notes = dto.notes;

    if (punchType === 'OUT' && matchingInPunch) {
      const durationMs = Math.max(0, effectiveDate.getTime() - matchingInPunch.punchedAt.getTime());
      const { hoursDecimal, formattedDuration } = PunchService.calculateWorkedHours(durationMs);

      shiftDuration = `${hoursDecimal} hrs`;
      if (!notes) {
        notes = roundingResult.isRounded
          ? `Sign Out (${formattedDuration} - ${hoursDecimal} hrs worked - Snapped to ${roundingResult.targetTimeStr})`
          : `Sign Out (${formattedDuration} - ${hoursDecimal} hrs worked)`;
      }
    } else if (punchType === 'IN' && !notes) {
      notes = roundingResult.isRounded ? `Sign In (Snapped to ${roundingResult.targetTimeStr})` : 'Sign In';
    }

    // 9. Resolve historical branch & work area snapshot (Priority: explicit DTO -> Kiosk Device -> Employee Home Branch)
    const deviceBranchId = await DeviceService.getBranchIdByDeviceToken(dto.deviceId);
    const resolvedBranchId = dto.branchId ?? deviceBranchId ?? employee.homeBranchId ?? null;
    const resolvedWorkArea = dto.workArea?.trim() || employee.workArea || 'General';

    // 10. Atomically save punch and clear any manual shift override for today
    const createdPunch = await prisma.$transaction(async (tx) => {
      const inserted = await tx.punch.create({
        data: {
          employeeId: employee.id,
          badgeNumber: employee.badgeNumber,
          punchType,
          punchedAt: effectiveDate,
          rawPunchedAt: now,
          branchId: resolvedBranchId,
          workArea: resolvedWorkArea,
          notes: notes || null,
        },
        include: { branch: true },
      });

      await tx.shiftOverride.deleteMany({
        where: {
          employeeId: employee.id,
          shiftDate: todayDateStr,
        },
      });

      return inserted;
    });

    const formattedTime = effectiveDate.toLocaleTimeString('en-US', {
      timeZone: DEFAULT_TIMEZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    const employeeName = `${employee.firstName} ${employee.lastName}`;
    const punch: Punch = {
      id: createdPunch.id,
      employeeId: employee.id,
      badgeNumber: employee.badgeNumber,
      employeeName,
      punchType,
      punchedAt: effectiveIso,
      rawPunchedAt: rawIso,
      branchId: createdPunch.branchId ?? null,
      branchCode: createdPunch.branch?.code ?? null,
      branchName: createdPunch.branch?.name ?? null,
      workArea: createdPunch.workArea ?? employee.workArea ?? 'General',
      notes: createdPunch.notes ?? undefined,
    };

    SSEService.broadcast('PUNCH_CREATED', {
      punch,
      employeeName,
      formattedTime,
      punchType,
      shiftDuration,
    });

    return {
      punch,
      employeeName,
      formattedTime,
      punchType,
      shiftDuration,
    };
  }

  /**
   * Retrieves raw punch logs with multi-parameter filtering and pagination.
   */
  public static async getPunches(filters: {
    employeeId?: number;
    badgeNumber?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }): Promise<PunchQueryResult> {
    const settings = await SettingsService.getSettings();
    const where: Prisma.PunchWhereInput = {};

    if (filters.employeeId) {
      where.employeeId = filters.employeeId;
    }

    if (filters.badgeNumber) {
      where.badgeNumber = filters.badgeNumber.trim();
    }

    if (filters.date) {
      const { startIso, endIso } = getLocalDayRange(filters.date);
      where.punchedAt = { gte: new Date(startIso), lte: new Date(endIso) };
    } else if (filters.startDate || filters.endDate) {
      where.punchedAt = {};
      if (filters.startDate) {
        where.punchedAt.gte = new Date(getLocalDayRange(filters.startDate).startIso);
      }
      if (filters.endDate) {
        where.punchedAt.lte = new Date(getLocalDayRange(filters.endDate).endIso);
      }
    }

    const limit = filters.limit || 200;
    const offset = filters.offset || 0;

    const [rows, totalCount] = await Promise.all([
      prisma.punch.findMany({
        where,
        include: { employee: true, branch: true },
        orderBy: { punchedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.punch.count({ where }),
    ]);

    const punches: Punch[] = rows.map((r) => ({
      id: r.id,
      employeeId: r.employeeId,
      badgeNumber: r.badgeNumber,
      employeeName: PunchService.formatEmployeeName(
        r.employee.firstName,
        r.employee.lastName,
        settings.lastNameOrder
      ),
      punchType: r.punchType as PunchType,
      punchedAt: r.punchedAt.toISOString(),
      rawPunchedAt: (r.rawPunchedAt ?? r.punchedAt).toISOString(),
      branchId: r.branchId ?? null,
      branchCode: r.branch?.code ?? null,
      branchName: r.branch?.name ?? null,
      workArea: r.workArea ?? r.employee.workArea ?? 'General',
      notes: r.notes ?? undefined,
    }));

    return { punches, totalCount };
  }

  /**
   * Consolidates Sign In / Sign Out punches into daily shift records per employee,
   * incorporating manual status overrides and automatic Late / Off detection.
   */
  public static async getTimecards(filters: {
    employeeId?: number;
    branchId?: number;
    workArea?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<TimecardReportResult> {
    const settings = await SettingsService.getSettings();

    const punchWhere: Prisma.PunchWhereInput = {};
    const overrideWhere: Prisma.ShiftOverrideWhereInput = {};

    if (filters.employeeId) {
      punchWhere.employeeId = filters.employeeId;
      overrideWhere.employeeId = filters.employeeId;
    }

    if (filters.date) {
      const { startIso, endIso } = getLocalDayRange(filters.date);
      punchWhere.punchedAt = { gte: new Date(startIso), lte: new Date(endIso) };
      overrideWhere.shiftDate = filters.date;
    } else {
      if (filters.startDate || filters.endDate) {
        punchWhere.punchedAt = {};
        overrideWhere.shiftDate = {};
        if (filters.startDate) {
          punchWhere.punchedAt.gte = new Date(getLocalDayRange(filters.startDate).startIso);
          overrideWhere.shiftDate.gte = filters.startDate;
        }
        if (filters.endDate) {
          punchWhere.punchedAt.lte = new Date(getLocalDayRange(filters.endDate).endIso);
          overrideWhere.shiftDate.lte = filters.endDate;
        }
      }
    }

    const [punchRows, overrideRows] = await Promise.all([
      prisma.punch.findMany({
        where: punchWhere,
        include: {
          branch: true,
          employee: { include: { homeBranch: true } },
        },
        orderBy: [{ employeeId: 'asc' }, { punchedAt: 'asc' }],
      }),
      prisma.shiftOverride.findMany({
        where: overrideWhere,
        include: {
          employee: { include: { homeBranch: true } },
        },
      }),
    ]);

    const dailyEmpMap = new Map<
      string,
      {
        employeeId: number;
        employeeName: string;
        badgeNumber: string;
        date: string;
        branchId?: number | null;
        branchCode?: string | null;
        branchName?: string | null;
        clientCompany?: string | null;
        workArea?: string | null;
        punches: Array<{ punchType: string; punchedAt: string; notes?: string | null }>;
        overrideStatus?: ShiftStatus;
        overrideNotes?: string;
      }
    >();

    for (const row of punchRows) {
      const punchedIso = row.punchedAt.toISOString();
      const dateStr = formatLocalDate(punchedIso);
      const key = `${row.employeeId}_${dateStr}`;

      const effectiveBranch = row.branch ?? row.employee.homeBranch ?? null;
      const effectiveWorkArea = row.workArea || row.employee.workArea || 'General';

      if (!dailyEmpMap.has(key)) {
        dailyEmpMap.set(key, {
          employeeId: row.employeeId,
          employeeName: PunchService.formatEmployeeName(
            row.employee.firstName,
            row.employee.lastName,
            settings.lastNameOrder
          ),
          badgeNumber: row.badgeNumber,
          date: dateStr,
          branchId: effectiveBranch?.id ?? null,
          branchCode: effectiveBranch?.code ?? null,
          branchName: effectiveBranch?.name ?? null,
          clientCompany: row.employee.department || null,
          workArea: effectiveWorkArea,
          punches: [],
        });
      } else {
        // Prefer explicit punch snapshot if present
        const entry = dailyEmpMap.get(key)!;
        if (row.branch) {
          entry.branchId = row.branch.id;
          entry.branchCode = row.branch.code;
          entry.branchName = row.branch.name;
        }
        if (row.workArea) {
          entry.workArea = row.workArea;
        }
      }

      dailyEmpMap.get(key)!.punches.push({
        punchType: row.punchType,
        punchedAt: punchedIso,
        notes: row.notes,
      });
    }

    for (const ov of overrideRows) {
      const key = `${ov.employeeId}_${ov.shiftDate}`;
      if (!dailyEmpMap.has(key)) {
        dailyEmpMap.set(key, {
          employeeId: ov.employeeId,
          employeeName: PunchService.formatEmployeeName(
            ov.employee.firstName,
            ov.employee.lastName,
            settings.lastNameOrder
          ),
          badgeNumber: ov.employee.badgeNumber,
          date: ov.shiftDate,
          branchId: ov.employee.homeBranch?.id ?? null,
          branchCode: ov.employee.homeBranch?.code ?? null,
          branchName: ov.employee.homeBranch?.name ?? null,
          clientCompany: ov.employee.department || null,
          workArea: ov.employee.workArea || 'General',
          punches: [],
          overrideStatus: ov.status as ShiftStatus,
          overrideNotes: ov.notes ?? undefined,
        });
      } else {
        const entry = dailyEmpMap.get(key)!;
        entry.overrideStatus = ov.status as ShiftStatus;
        if (ov.notes) {
          entry.overrideNotes = ov.notes;
        }
      }
    }

    const targetSingleDate =
      filters.date ||
      (filters.startDate && filters.endDate && filters.startDate === filters.endDate ? filters.startDate : undefined);
    const todayDateStr = formatLocalDate(new Date());
    const datesToPopulateRoster = new Set<string>();

    if (targetSingleDate) {
      datesToPopulateRoster.add(targetSingleDate);
    } else if (!filters.startDate && !filters.endDate) {
      datesToPopulateRoster.add(todayDateStr);
    }

    if (datesToPopulateRoster.size > 0) {
      const activeEmployees = await prisma.employee.findMany({
        where: {
          isActive: true,
          ...(filters.employeeId ? { id: filters.employeeId } : {}),
        },
        include: { homeBranch: true },
        orderBy: { badgeNumber: 'asc' },
      });

      for (const dStr of datesToPopulateRoster) {
        for (const emp of activeEmployees) {
          const key = `${emp.id}_${dStr}`;
          if (!dailyEmpMap.has(key)) {
            dailyEmpMap.set(key, {
              employeeId: emp.id,
              employeeName: PunchService.formatEmployeeName(
                emp.firstName,
                emp.lastName,
                settings.lastNameOrder
              ),
              badgeNumber: emp.badgeNumber,
              date: dStr,
              branchId: emp.homeBranch?.id ?? null,
              branchCode: emp.homeBranch?.code ?? null,
              branchName: emp.homeBranch?.name ?? null,
              clientCompany: emp.department || null,
              workArea: emp.workArea || 'General',
              punches: [],
            });
          }
        }
      }
    }

    const shifts: TimecardShift[] = [];
    let totalHours = 0;
    let completedCount = 0;
    let inProgressCount = 0;
    const normalizedAreaFilter = filters.workArea?.trim().toLowerCase();

    for (const [key, group] of dailyEmpMap.entries()) {
      // Apply optional Branch & Work Area filters before aggregating KPIs
      if (filters.branchId && group.branchId !== filters.branchId) {
        continue;
      }
      if (normalizedAreaFilter && (group.workArea || '').trim().toLowerCase() !== normalizedAreaFilter) {
        continue;
      }

      let firstInTime: string | null = null;
      let lastOutTime: string | null = null;
      let dayDurationMs = 0;
      let isCurrentlyIn = false;
      let currentInTime: string | null = null;

      for (const p of group.punches) {
        if (p.punchType === 'IN') {
          if (!firstInTime) firstInTime = p.punchedAt;
          currentInTime = p.punchedAt;
          isCurrentlyIn = true;
        } else if (p.punchType === 'OUT') {
          lastOutTime = p.punchedAt;
          if (currentInTime) {
            dayDurationMs += Math.max(0, new Date(p.punchedAt).getTime() - new Date(currentInTime).getTime());
            currentInTime = null;
          }
          isCurrentlyIn = false;
        }
      }

      const { hoursDecimal, formattedDuration } = PunchService.calculateWorkedHours(dayDurationMs);
      const hasPunches = firstInTime !== null || lastOutTime !== null;
      const isCompleted = !isCurrentlyIn && lastOutTime !== null;
      const isLate = firstInTime ? PunchService.isPunchLate(firstInTime, settings) : false;

      let status: ShiftStatus;
      if (group.overrideStatus) {
        status = group.overrideStatus;
      } else if (!hasPunches) {
        status = 'OFF';
      } else if (isLate) {
        status = 'LATE';
      } else if (isCompleted) {
        status = 'COMPLETED';
      } else {
        status = 'IN_PROGRESS';
      }

      const hasCompletedHours =
        status !== 'OFF' && status !== 'VACATION' && (isCompleted || status === 'COMPLETED') && dayDurationMs > 0;

      if (status === 'OFF' || status === 'VACATION') {
        // 0 worked hours
      } else if (isCompleted || status === 'COMPLETED') {
        completedCount++;
        totalHours += hoursDecimal;
      } else {
        inProgressCount++;
      }

      let displayDuration = '--';
      if (status === 'VACATION') displayDuration = 'Vacation';
      else if (status === 'OFF') displayDuration = 'Off';
      else if (hasCompletedHours) displayDuration = formattedDuration;
      else if (status === 'COMPLETED') displayDuration = '0h 00m';
      else displayDuration = 'In Progress';

      const defaultNotes =
        status === 'VACATION'
          ? 'Vacation'
          : status === 'OFF'
          ? 'Off'
          : isCompleted
          ? `Sign Out (${hoursDecimal} hrs)`
          : 'Sign In';

      shifts.push({
        id: `shift-${key}`,
        employeeId: group.employeeId,
        employeeName: group.employeeName,
        badgeNumber: group.badgeNumber,
        date: group.date,
        clockInTime: status === 'OFF' || status === 'VACATION' ? '' : firstInTime || '',
        clockOutTime: status === 'OFF' || status === 'VACATION' ? undefined : lastOutTime || undefined,
        hoursWorked: hasCompletedHours ? hoursDecimal : 0,
        formattedDuration: displayDuration,
        status,
        branchId: group.branchId ?? null,
        branchCode: group.branchCode ?? null,
        branchName: group.branchName ?? null,
        clientCompany: group.clientCompany ?? null,
        workArea: group.workArea ?? 'General',
        notes: group.overrideNotes || defaultNotes,
      });
    }

    shifts.sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return a.badgeNumber.localeCompare(b.badgeNumber);
    });

    return {
      shifts,
      totalHours: parseFloat(totalHours.toFixed(2)),
      completedShiftsCount: completedCount,
      inProgressCount,
    };
  }

  /**
   * Generates standardized payroll CSV export.
   */
  public static async exportTimecardsCsv(filters: {
    employeeId?: number;
    branchId?: number;
    workArea?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<string> {
    const settings = await SettingsService.getSettings();
    const useCsvRounder = settings.csvHourRounder !== false;
    const refDateForWeek = filters.date || filters.startDate || formatLocalDate(new Date());
    const refWeek = getWeekRange(refDateForWeek);

    const [report, weeklyShiftsReport] = await Promise.all([
      PunchService.getTimecards(filters),
      PunchService.getTimecards({
        employeeId: filters.employeeId,
        branchId: filters.branchId,
        workArea: filters.workArea,
        startDate: refWeek.weekStart,
        endDate: refWeek.weekEnd,
      }),
    ]);

    const getStandardRoundedShiftHours = (hoursWorked: number, dateStr: string): number => {
      if (!hoursWorked || hoursWorked <= 0) return 0;
      if (!useCsvRounder) return parseFloat(hoursWorked.toFixed(2));
      const isSat = isSaturdayInZone(dateStr, DEFAULT_TIMEZONE);
      if (isSat && hoursWorked >= 6.0 && hoursWorked <= 8.5) return 7;
      if (!isSat && hoursWorked >= 9.0 && hoursWorked <= 11.5) return 10;
      return Math.round(hoursWorked);
    };

    const getEmpWeekBreakdown = (employeeId: number, weekStart: string, weekEnd: string) => {
      let rawMonThuSum = 0;
      let roundedMonThuSum = 0;
      let fridayHours = 0;
      let saturdayHours = 0;

      for (const sh of weeklyShiftsReport.shifts) {
        if (sh.employeeId === employeeId && sh.date >= weekStart && sh.date <= weekEnd) {
          const hrs = sh.hoursWorked || 0;
          if (hrs <= 0) continue;
          const shiftHrs = getStandardRoundedShiftHours(hrs, sh.date);
          if (isSaturdayInZone(sh.date, DEFAULT_TIMEZONE)) saturdayHours += shiftHrs;
          else if (isFridayInZone(sh.date, DEFAULT_TIMEZONE)) fridayHours += shiftHrs;
          else {
            rawMonThuSum += hrs;
            roundedMonThuSum += shiftHrs;
          }
        }
      }

      if (!useCsvRounder) {
        const regularHours = parseFloat(Math.min(40, rawMonThuSum).toFixed(2));
        const extraMonThuOt = Math.max(0, rawMonThuSum - 40);
        const fridayOtHours = parseFloat((fridayHours + extraMonThuOt).toFixed(2));
        const saturdayOtHours = parseFloat(saturdayHours.toFixed(2));
        const totalOtHours = parseFloat((fridayOtHours + saturdayOtHours).toFixed(2));
        const totalWeekHours = parseFloat((regularHours + totalOtHours).toFixed(2));
        return {
          regularHours,
          fridayOtHours,
          saturdayOtHours,
          totalOtHours,
          totalWeekHours,
          weekRangeLabel: `${weekStart} to ${weekEnd}`,
        };
      }

      const regularHours =
        rawMonThuSum >= 38 || roundedMonThuSum >= 40 ? 40 : Math.min(40, Math.round(roundedMonThuSum));
      const fridayOtHours = fridayHours >= 9 && fridayHours <= 11 ? 10 : Math.round(fridayHours);
      const saturdayOtHours = saturdayHours >= 6 && saturdayHours <= 8 ? 7 : Math.round(saturdayHours);
      const totalOtHours = fridayOtHours + saturdayOtHours;
      const totalWeekHours = regularHours + totalOtHours;

      return {
        regularHours,
        fridayOtHours,
        saturdayOtHours,
        totalOtHours,
        totalWeekHours,
        weekRangeLabel: `${weekStart} to ${weekEnd}`,
      };
    };

    const formatCsvNum = (val: number): string => (useCsvRounder ? val.toFixed(1) : val.toFixed(2));

    const headers = [
      'Employee Name',
      'Badge Number',
      'Branch Code',
      'Branch Name',
      'Client Company',
      'Work Area',
      'Selected Day / Period Hours',
      'Regular Hours (Standard 40h)',
      'Friday Overtime (Standard 10h)',
      'Saturday Overtime (Standard 7h)',
      'Total Overtime Hours',
      'Week Hours (Mon-Sun)',
      'Reference Week',
      'Notes',
    ];

    let employeesToExport: Array<{
      id: number;
      badgeNumber: string;
      displayName: string;
      branchCode: string;
      branchName: string;
      clientCompany: string;
      workArea: string;
    }> = [];

    if (filters.employeeId) {
      const emp = await EmployeeService.getById(filters.employeeId);
      if (emp) {
        employeesToExport.push({
          id: emp.id,
          badgeNumber: emp.badgeNumber,
          displayName: PunchService.formatEmployeeName(emp.firstName, emp.lastName, settings.lastNameOrder),
          branchCode: emp.homeBranchCode || '',
          branchName: emp.homeBranchName || '',
          clientCompany: emp.department || '',
          workArea: emp.workArea || 'General',
        });
      } else if (report.shifts.length > 0) {
        const firstShift = report.shifts[0];
        employeesToExport.push({
          id: firstShift.employeeId,
          badgeNumber: firstShift.badgeNumber,
          displayName: firstShift.employeeName,
          branchCode: firstShift.branchCode || '',
          branchName: firstShift.branchName || '',
          clientCompany: firstShift.clientCompany || '',
          workArea: firstShift.workArea || 'General',
        });
      }
    } else {
      const allActive = await EmployeeService.getAll(undefined, true, filters.branchId);
      const areaFilter = filters.workArea?.trim().toLowerCase();
      const filteredActive = areaFilter
        ? allActive.filter((e) => (e.workArea || '').trim().toLowerCase() === areaFilter)
        : allActive;
      filteredActive.sort((a, b) => a.badgeNumber.localeCompare(b.badgeNumber));
      employeesToExport = filteredActive.map((e) => ({
        id: e.id,
        badgeNumber: e.badgeNumber,
        displayName: PunchService.formatEmployeeName(e.firstName, e.lastName, settings.lastNameOrder),
        branchCode: e.homeBranchCode || '',
        branchName: e.homeBranchName || '',
        clientCompany: e.department || '',
        workArea: e.workArea || 'General',
      }));
    }

    const rows: string[][] = [];
    let totalPeriodAll = 0;
    let totalRegularAll = 0;
    let totalFridayOtAll = 0;
    let totalSaturdayOtAll = 0;
    let totalOtAll = 0;
    let totalWeekAll = 0;

    for (const emp of employeesToExport) {
      const empShifts = report.shifts.filter((s) => s.employeeId === emp.id);
      let empPeriodHours = 0;
      const notesList: string[] = [];

      // Use the latest shift's historical branch/area snapshot if available
      const latestShift = empShifts[0];
      const rowBranchCode = latestShift?.branchCode || emp.branchCode;
      const rowBranchName = latestShift?.branchName || emp.branchName;
      const rowClientCompany = latestShift?.clientCompany || emp.clientCompany;
      const rowWorkArea = latestShift?.workArea || emp.workArea;

      for (const sh of empShifts) {
        empPeriodHours += getStandardRoundedShiftHours(sh.hoursWorked || 0, sh.date);
        if (sh.notes && sh.notes.trim() !== '' && sh.notes.trim() !== 'Off') {
          notesList.push(sh.notes.trim());
        }
      }

      const empNotes = Array.from(new Set(notesList)).join('; ');
      const empWeek = getEmpWeekBreakdown(emp.id, refWeek.weekStart, refWeek.weekEnd);

      totalPeriodAll += empPeriodHours;
      totalRegularAll += empWeek.regularHours;
      totalFridayOtAll += empWeek.fridayOtHours;
      totalSaturdayOtAll += empWeek.saturdayOtHours;
      totalOtAll += empWeek.totalOtHours;
      totalWeekAll += empWeek.totalWeekHours;

      rows.push([
        `"${emp.displayName.replace(/"/g, '""')}"`,
        `"${emp.badgeNumber}"`,
        `"${rowBranchCode.replace(/"/g, '""')}"`,
        `"${rowBranchName.replace(/"/g, '""')}"`,
        `"${rowClientCompany.replace(/"/g, '""')}"`,
        `"${rowWorkArea.replace(/"/g, '""')}"`,
        formatCsvNum(empPeriodHours),
        formatCsvNum(empWeek.regularHours),
        formatCsvNum(empWeek.fridayOtHours),
        formatCsvNum(empWeek.saturdayOtHours),
        formatCsvNum(empWeek.totalOtHours),
        formatCsvNum(empWeek.totalWeekHours),
        `"${empWeek.weekRangeLabel}"`,
        `"${empNotes.replace(/"/g, '""')}"`,
      ]);
    }

    if (!filters.employeeId && employeesToExport.length > 0) {
      rows.push([
        '"TOTAL (ALL LISTED EMPLOYEES)"',
        '""',
        '""',
        '""',
        '""',
        '""',
        formatCsvNum(totalPeriodAll),
        formatCsvNum(totalRegularAll),
        formatCsvNum(totalFridayOtAll),
        formatCsvNum(totalSaturdayOtAll),
        formatCsvNum(totalOtAll),
        formatCsvNum(totalWeekAll),
        `"${refWeek.weekStart} to ${refWeek.weekEnd}"`,
        '""',
      ]);
    }

    return [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(',')), ''].join('\n');
  }

  /**
   * Generates raw punches CSV export.
   */
  public static async exportToCsv(filters: {
    employeeId?: number;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<string> {
    const result = await PunchService.getPunches({
      employeeId: filters.employeeId,
      date: filters.date,
      startDate: filters.startDate,
      endDate: filters.endDate,
      limit: 10000,
      offset: 0,
    });

    const headers = ['Punch ID', 'Employee Name', 'Badge Number', 'Type (IN/OUT)', 'Date & Time', 'Notes'];
    const rows = result.punches.map((p) => [
      p.id,
      `"${(p.employeeName || '').replace(/"/g, '""')}"`,
      `"${p.badgeNumber}"`,
      p.punchType,
      `"${new Date(p.punchedAt).toLocaleString('en-US', { timeZone: DEFAULT_TIMEZONE })}"`,
      `"${(p.notes || '').replace(/"/g, '""')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Updates an existing punch record (admin editing).
   */
  public static async updatePunch(id: number, dto: UpdatePunchDTO): Promise<Punch> {
    const existing = await prisma.punch.findUnique({
      where: { id },
      include: { employee: true },
    });

    if (!existing) {
      throw new Error(`Punch record #${id} not found.`);
    }

    let employeeId = existing.employeeId;
    let badgeNumber = existing.badgeNumber;

    if (dto.employeeId && dto.employeeId !== existing.employeeId) {
      const emp = await EmployeeService.getById(dto.employeeId);
      if (!emp) throw new Error(`Employee #${dto.employeeId} not found.`);
      employeeId = emp.id;
      badgeNumber = emp.badgeNumber;
    }

    const updated = await prisma.punch.update({
      where: { id },
      data: {
        employeeId,
        badgeNumber,
        punchType: dto.punchType || existing.punchType,
        punchedAt: dto.punchedAt ? new Date(dto.punchedAt) : existing.punchedAt,
        rawPunchedAt:
          dto.rawPunchedAt !== undefined
            ? dto.rawPunchedAt
              ? new Date(dto.rawPunchedAt)
              : null
            : existing.rawPunchedAt ?? existing.punchedAt,
        notes: dto.notes !== undefined ? dto.notes : existing.notes,
      },
      include: { employee: true },
    });

    const punch: Punch = {
      id: updated.id,
      employeeId: updated.employeeId,
      badgeNumber: updated.badgeNumber,
      employeeName: `${updated.employee.firstName} ${updated.employee.lastName}`,
      punchType: updated.punchType as PunchType,
      punchedAt: updated.punchedAt.toISOString(),
      rawPunchedAt: (updated.rawPunchedAt ?? updated.punchedAt).toISOString(),
      notes: updated.notes ?? undefined,
    };

    SSEService.broadcast('PUNCH_UPDATED', { punch });
    return punch;
  }

  /**
   * Updates or synchronizes a daily timecard shift atomically inside a PostgreSQL transaction.
   */
  public static async updateShift(dto: UpdateShiftDTO): Promise<TimecardShift> {
    const { employeeId, date, clockInTime, clockOutTime, status, branchId, workArea, notes } = dto;

    const employee = await EmployeeService.getById(employeeId);
    if (!employee) {
      throw new Error(`Employee #${employeeId} not found.`);
    }

    const todayDateStr = formatLocalDate(new Date());
    if (date > todayDateStr) {
      if ((status && status !== 'OFF' && status !== 'VACATION') || clockInTime || clockOutTime) {
        throw new Error(
          'Future dates only allow scheduling Off or Vacation status. Sign In and Sign Out times cannot be recorded for future dates.'
        );
      }
    }

    const { startIso, endIso } = getLocalDayRange(date);
    const dayStartDate = new Date(startIso);
    const dayEndDate = new Date(endIso);

    await prisma.$transaction(async (tx) => {
      const dayPunches = await tx.punch.findMany({
        where: {
          employeeId,
          punchedAt: { gte: dayStartDate, lte: dayEndDate },
        },
        orderBy: { punchedAt: 'asc' },
      });

      const inPunch = dayPunches.find((p) => p.punchType === 'IN');
      const outPunch = dayPunches.find((p) => p.punchType === 'OUT');

      const effectiveBranchId =
        branchId !== undefined ? branchId : inPunch?.branchId ?? employee.homeBranchId ?? null;
      const effectiveWorkArea =
        workArea !== undefined
          ? workArea || 'General'
          : inPunch?.workArea ?? employee.workArea ?? 'General';

      if (status === 'OFF' || status === 'VACATION') {
        await tx.punch.deleteMany({
          where: {
            employeeId,
            punchedAt: { gte: dayStartDate, lte: dayEndDate },
          },
        });

        await tx.shiftOverride.upsert({
          where: { uq_shift_overrides_emp_date: { employeeId, shiftDate: date } },
          update: {
            status,
            notes: notes || (status === 'VACATION' ? 'Vacation' : 'Off'),
          },
          create: {
            employeeId,
            shiftDate: date,
            status,
            notes: notes || (status === 'VACATION' ? 'Vacation' : 'Off'),
          },
        });
        return;
      }

      // 1. Handle Clock In Time
      if (clockInTime) {
        if (inPunch) {
          await tx.punch.update({
            where: { id: inPunch.id },
            data: {
              punchedAt: new Date(clockInTime),
              branchId: effectiveBranchId,
              workArea: effectiveWorkArea,
              notes: notes || inPunch.notes,
            },
          });
        } else {
          await tx.punch.create({
            data: {
              employeeId: employee.id,
              badgeNumber: employee.badgeNumber,
              punchType: 'IN',
              punchedAt: new Date(clockInTime),
              branchId: effectiveBranchId,
              workArea: effectiveWorkArea,
              notes: notes || 'Sign In',
            },
          });
        }
      } else if (clockInTime === '' && inPunch) {
        await tx.punch.delete({ where: { id: inPunch.id } });
      }

      // 2. Handle Clock Out Time
      if (clockOutTime && status !== 'IN_PROGRESS') {
        if (outPunch) {
          await tx.punch.update({
            where: { id: outPunch.id },
            data: {
              punchedAt: new Date(clockOutTime),
              branchId: effectiveBranchId,
              workArea: effectiveWorkArea,
              notes: notes || outPunch.notes,
            },
          });
        } else {
          await tx.punch.create({
            data: {
              employeeId: employee.id,
              badgeNumber: employee.badgeNumber,
              punchType: 'OUT',
              punchedAt: new Date(clockOutTime),
              branchId: effectiveBranchId,
              workArea: effectiveWorkArea,
              notes: notes || 'Sign Out',
            },
          });
        }
      } else if ((clockOutTime === null || clockOutTime === '' || status === 'IN_PROGRESS') && outPunch) {
        await tx.punch.delete({ where: { id: outPunch.id } });
      }

      // 3. Persist manual status selection if provided
      if (status) {
        await tx.shiftOverride.upsert({
          where: { uq_shift_overrides_emp_date: { employeeId, shiftDate: date } },
          update: { status, notes: notes || null },
          create: { employeeId, shiftDate: date, status, notes: notes || null },
        });
      }
    });

    const report = await PunchService.getTimecards({ employeeId, date });
    const shift = report.shifts.find((s) => s.employeeId === employeeId && s.date === date);

    if (!shift) {
      throw new Error(`Failed to generate updated shift for ${employee.firstName} ${employee.lastName} on ${date}.`);
    }

    SSEService.broadcast('SHIFT_UPDATED', { shift });
    return shift;
  }

  /**
   * Deletes a single punch entry (admin correction).
   */
  public static async deletePunch(id: number): Promise<boolean> {
    try {
      await prisma.punch.delete({ where: { id } });
      SSEService.broadcast('PUNCH_DELETED', { punchId: id });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2025') {
        return false;
      }
      throw err;
    }
  }

  /**
   * Resets all historical punches and shift overrides to start a new payroll cycle.
   * Preserves employee accounts, badges, and PINs.
   */
  public static async resetAllPunches(): Promise<{ deletedCount: number; resetAt: string }> {
    const [deletedPunches] = await prisma.$transaction([
      prisma.punch.deleteMany(),
      prisma.shiftOverride.deleteMany(),
    ]);

    const now = new Date().toISOString();
    SSEService.broadcast('PUNCH_RESET', { resetAt: now });

    return {
      deletedCount: deletedPunches.count,
      resetAt: now,
    };
  }
}
