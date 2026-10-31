import { db } from '../config/database';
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
 * and payroll timecard reports.
 */
export class PunchService {
  /**
   * Evaluates whether a Clock In timestamp is considered "Late":
   * - Monday–Friday: strictly after shiftStartTime (06:00) + signInLateGraceMinutes (5m) = 06:05 AM
   * - Saturday: strictly after saturdayShiftStartTime (05:00) + signInLateGraceMinutes (5m) = 05:05 AM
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
   * For standard full-day shifts (>= 6 hours elapsed, e.g. 6:00 AM to 4:30 PM = 10.5 hrs),
   * deducts 30 minutes (0.5 hr) for the unpaid lunch break, resulting in exact 10.00 worked hours.
   */
  public static calculateWorkedHours(durationMs: number): {
    hoursDecimal: number;
    formattedDuration: string;
  } {
    const rawHours = durationMs / (1000 * 60 * 60);
    // Deduct 30 min (0.5 hr) unpaid lunch for shifts of 6+ hours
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
      if (lang === 'es') {
        return `${s} ${s === 1 ? 'segundo' : 'segundos'}`;
      }
      if (lang === 'fr') {
        return `${s} ${s === 1 ? 'seconde' : 'secondes'}`;
      }
      return `${s} ${s === 1 ? 'second' : 'seconds'}`;
    } else {
      const mins = Math.floor(s / 60);
      if (lang === 'es') {
        return `${mins} ${mins === 1 ? 'minuto' : 'minutos'}`;
      }
      if (lang === 'fr') {
        return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
      }
      return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
    }
  }

  /**
   * Records a new attendance punch, automatically detecting whether the employee
   * is Signing IN (Clock In) or Signing OUT (Clock Out), and calculates worked shift hours.
   */
  public static createPunch(dto: CreatePunchDTO): {
    punch: Punch;
    employeeName: string;
    formattedTime: string;
    punchType: PunchType;
    shiftDuration?: string;
  } {
    const lang = dto.language || 'en';

    // 1. Authenticate employee credentials
    const employee = EmployeeService.verifyCredentials(dto.badgeNumber, dto.pin, lang);
    const now = new Date();
    const nowIso = now.toISOString();
    const nowTime = now.getTime();
    
    // Business-timezone-aware calendar day range for Chicago (00:00:00 to 23:59:59)
    const { localDateStr: todayDateStr } = getLocalDayRange(now);

    // 2. Fetch employee's absolute latest punch across all history (Finite State Machine)
    const lastPunch = db.prepare(`
      SELECT id, punch_type, punched_at, raw_punched_at, notes
      FROM punches
      WHERE employee_id = ?
      ORDER BY punched_at DESC, id DESC
      LIMIT 1
    `).get(employee.id) as { id: number; punch_type: string; punched_at: string; raw_punched_at?: string; notes?: string } | undefined;

    // 3. Check rapid duplicate punch within cooldown threshold (e.g. 60 seconds)
    const thresholdSecondsRow = db.prepare(`
      SELECT value FROM settings WHERE key = 'duplicate_punch_threshold_seconds'
    `).get() as { value: string } | undefined;
    const thresholdSeconds = thresholdSecondsRow ? parseInt(thresholdSecondsRow.value, 10) : 60;

    if (lastPunch) {
      const lastPunchTime = new Date(lastPunch.punched_at).getTime();
      const diffSeconds = Math.floor((nowTime - lastPunchTime) / 1000);

      if (diffSeconds < thresholdSeconds) {
        const timeText = PunchService.formatElapsedTime(diffSeconds, lang);
        if (lang === 'es') {
          throw new Error(`Ya registrado hace ${timeText}.`);
        } else if (lang === 'fr') {
          throw new Error(`Déjà enregistré il y a ${timeText}.`);
        } else {
          throw new Error(`Already registered ${timeText} ago.`);
        }
      }
    }

    // 4. Retrieve system settings for rounding & minimum locks
    const settings = SettingsService.getSettings();

    // 5. Automatic Shift State Detection:
    // If employee's last punch was 'IN', they are actively clocked in -> Next transition is 'OUT'.
    // If employee's last punch was 'OUT' (or no history), they are clocked out -> Next transition is 'IN'.
    const isCurrentlyClockedIn = !!(lastPunch && lastPunch.punch_type === 'IN');
    let punchType: PunchType = dto.punchType || (isCurrentlyClockedIn ? 'OUT' : 'IN');

    // 6. Strict 1 Shift Per Day Rule (Only applies when starting a NEW shift / Sign IN):
    // If the employee already completed their shift today (their last punch was an 'OUT'
    // on today's local business calendar date), block starting another shift until midnight.
    if (punchType === 'IN' && lastPunch && lastPunch.punch_type === 'OUT') {
      const lastOutDateStr = formatLocalDate(lastPunch.punched_at);
      if (lastOutDateStr === todayDateStr) {
        if (lang === 'es') {
          throw new Error('Ya ha completado su turno de hoy (Entrada y Salida registradas). Podrá registrar un nuevo turno a partir de las 12:00 AM de mañana.');
        } else if (lang === 'fr') {
          throw new Error("Vous avez déjà terminé votre quart de travail pour aujourd'hui (Entrée et Sortie enregistrées). Vous pourrez enregistrer un nouveau quart à partir de 00h00 demain.");
        } else {
          throw new Error('You have already completed your shift (Sign In and Sign Out) for today. New punches will be allowed starting tomorrow at 12:00 AM.');
        }
      }
    }

    // 7. Locate the matching clock-in punch if Signing OUT
    const matchingInPunch = isCurrentlyClockedIn
      ? lastPunch
      : (db.prepare(`
          SELECT id, punch_type, punched_at, notes
          FROM punches
          WHERE employee_id = ? AND punch_type = 'IN'
          ORDER BY punched_at DESC, id DESC
          LIMIT 1
        `).get(employee.id) as { id: number; punch_type: string; punched_at: string; notes?: string } | undefined);

    // 8. If attempting Sign OUT, enforce the 1-Hour Minimum Lock since Clock IN
    if (punchType === 'OUT' && matchingInPunch) {
      const inPunchTime = new Date(matchingInPunch.punched_at).getTime();
      const elapsedSeconds = Math.floor((nowTime - inPunchTime) / 1000);

      const minSignOutThresholdRow = db.prepare(`
        SELECT value FROM settings WHERE key = 'min_sign_out_threshold_seconds'
      `).get() as { value: string } | undefined;
      const minSignOutThreshold = minSignOutThresholdRow ? parseInt(minSignOutThresholdRow.value, 10) : 3600;

      if (elapsedSeconds < minSignOutThreshold) {
        const inTimeFormatted = new Date(matchingInPunch.punched_at).toLocaleTimeString('en-US', {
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
        } else if (lang === 'fr') {
          throw new Error(
            `Entrée déjà enregistrée à ${inTimeFormatted}. La sortie est verrouillée pendant au moins 1 heure (reste ${remainingMinutes} min).`
          );
        } else {
          throw new Error(
            `Already Signed In at ${inTimeFormatted}. Sign Out is locked for at least 1 hour (${remainingMinutes} min remaining).`
          );
        }
      }
    }

    // 9. Apply Punch Rounding & Grace Windows in America/Chicago timezone
    const roundingResult = applyPunchRounding(now, punchType, settings, DEFAULT_TIMEZONE);
    const effectiveIso = roundingResult.effectiveIso;
    const rawIso = nowIso;

    let shiftDuration: string | undefined = undefined;
    let notes = dto.notes;

    if (punchType === 'OUT' && matchingInPunch) {
      const durationMs = Math.max(0, new Date(effectiveIso).getTime() - new Date(matchingInPunch.punched_at).getTime());
      const { hoursDecimal, formattedDuration } = PunchService.calculateWorkedHours(durationMs);

      shiftDuration = `${hoursDecimal} hrs`;
      if (!notes) {
        if (roundingResult.isRounded) {
          notes = `Sign Out (${formattedDuration} - ${hoursDecimal} hrs worked - Snapped to ${roundingResult.targetTimeStr})`;
        } else {
          notes = `Sign Out (${formattedDuration} - ${hoursDecimal} hrs worked)`;
        }
      }
    } else if (punchType === 'IN') {
      if (!notes) {
        if (roundingResult.isRounded) {
          notes = `Sign In (Snapped to ${roundingResult.targetTimeStr})`;
        } else {
          notes = 'Sign In';
        }
      }
    }

    // 10. Save punch record into SQLite with both effective and raw timestamps
    const insertStmt = db.prepare(`
      INSERT INTO punches (employee_id, badge_number, punch_type, punched_at, raw_punched_at, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const result = insertStmt.run(
      employee.id,
      employee.badgeNumber,
      punchType,
      effectiveIso,
      rawIso,
      notes || null
    );

    // Clear any manual override for today when a live kiosk punch occurs so automatic rules apply cleanly
    db.prepare(`
      DELETE FROM shift_overrides
      WHERE employee_id = ? AND shift_date = ?
    `).run(employee.id, todayDateStr);

    // 11. Format return display time in business timezone
    const dateObj = new Date(effectiveIso);
    const formattedTime = dateObj.toLocaleTimeString('en-US', {
      timeZone: DEFAULT_TIMEZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    const punch: Punch = {
      id: Number(result.lastInsertRowid),
      employeeId: employee.id,
      badgeNumber: employee.badgeNumber,
      employeeName: `${employee.firstName} ${employee.lastName}`,
      punchType,
      punchedAt: effectiveIso,
      rawPunchedAt: rawIso,
      notes,
    };

    // Broadcast real-time SSE event to all connected dashboards
    SSEService.broadcast('PUNCH_CREATED', {
      punch,
      employeeName: `${employee.firstName} ${employee.lastName}`,
      formattedTime,
      punchType,
      shiftDuration,
    });

    return {
      punch,
      employeeName: `${employee.firstName} ${employee.lastName}`,
      formattedTime,
      punchType,
      shiftDuration,
    };
  }

  /**
   * Retrieves raw punch logs with multi-parameter filtering and pagination.
   */
  public static getPunches(filters: {
    employeeId?: number;
    badgeNumber?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }): PunchQueryResult {
    const settings = SettingsService.getSettings();
    const nameExpr = settings.lastNameOrder
      ? `(e.last_name || ' ' || e.first_name)`
      : `(e.first_name || ' ' || e.last_name)`;

    let query = `
      SELECT p.id, p.employee_id, p.badge_number, p.punch_type, p.punched_at, p.raw_punched_at, p.notes,
             ${nameExpr} AS employee_name
      FROM punches p
      JOIN employees e ON p.employee_id = e.id
      WHERE 1=1
    `;
    let countQuery = `
      SELECT COUNT(*) as total
      FROM punches p
      JOIN employees e ON p.employee_id = e.id
      WHERE 1=1
    `;

    const params: any[] = [];
    const countParams: any[] = [];

    if (filters.employeeId) {
      query += ' AND p.employee_id = ?';
      countQuery += ' AND p.employee_id = ?';
      params.push(filters.employeeId);
      countParams.push(filters.employeeId);
    }

    if (filters.badgeNumber) {
      query += ' AND p.badge_number = ?';
      countQuery += ' AND p.badge_number = ?';
      params.push(filters.badgeNumber.trim());
      countParams.push(filters.badgeNumber.trim());
    }

    // Exact single date filter (Local Calendar Day: 00:00:00 to 23:59:59)
    if (filters.date) {
      const { startIso, endIso } = getLocalDayRange(filters.date);
      query += ' AND p.punched_at >= ? AND p.punched_at <= ?';
      countQuery += ' AND p.punched_at >= ? AND p.punched_at <= ?';
      params.push(startIso, endIso);
      countParams.push(startIso, endIso);
    } else {
      if (filters.startDate) {
        const { startIso } = getLocalDayRange(filters.startDate);
        query += ' AND p.punched_at >= ?';
        countQuery += ' AND p.punched_at >= ?';
        params.push(startIso);
        countParams.push(startIso);
      }

      if (filters.endDate) {
        const { endIso } = getLocalDayRange(filters.endDate);
        query += ' AND p.punched_at <= ?';
        countQuery += ' AND p.punched_at <= ?';
        params.push(endIso);
        countParams.push(endIso);
      }
    }

    query += ' ORDER BY p.punched_at DESC';

    const limit = filters.limit || 200;
    const offset = filters.offset || 0;

    query += ' LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = db.prepare(query).all(...params) as any[];
    const countResult = db.prepare(countQuery).get(...countParams) as { total: number };

    const punches: Punch[] = rows.map((r) => ({
      id: r.id,
      employeeId: r.employee_id,
      badgeNumber: r.badge_number,
      employeeName: r.employee_name,
      punchType: r.punch_type as PunchType,
      punchedAt: r.punched_at,
      rawPunchedAt: r.raw_punched_at || r.punched_at,
      notes: r.notes,
    }));

    return {
      punches,
      totalCount: countResult.total,
    };
  }

  /**
   * Consolidates and pairs Sign In / Sign Out punches into clean daily shift records per employee,
   * incorporating manual status overrides (Working, Late, Completed, Off, Vacation) and automatic
   * Late (> 6:05 AM) and Off detection.
   */
  public static getTimecards(filters: {
    employeeId?: number;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): TimecardReportResult {
    const settings = SettingsService.getSettings();
    const nameExpr = settings.lastNameOrder
      ? `(e.last_name || ' ' || e.first_name)`
      : `(e.first_name || ' ' || e.last_name)`;

    let query = `
      SELECT p.id, p.employee_id, p.badge_number, p.punch_type, p.punched_at, p.notes,
             ${nameExpr} AS employee_name
      FROM punches p
      JOIN employees e ON p.employee_id = e.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters.employeeId) {
      query += ' AND p.employee_id = ?';
      params.push(filters.employeeId);
    }

    if (filters.date) {
      const { startIso, endIso } = getLocalDayRange(filters.date);
      query += ' AND p.punched_at >= ? AND p.punched_at <= ?';
      params.push(startIso, endIso);
    } else {
      if (filters.startDate) {
        const { startIso } = getLocalDayRange(filters.startDate);
        query += ' AND p.punched_at >= ?';
        params.push(startIso);
      }

      if (filters.endDate) {
        const { endIso } = getLocalDayRange(filters.endDate);
        query += ' AND p.punched_at <= ?';
        params.push(endIso);
      }
    }

    query += ' ORDER BY p.employee_id ASC, p.punched_at ASC';

    const rows = db.prepare(query).all(...params) as any[];

    // Also query shift_overrides matching the filter criteria
    let overrideQuery = `
      SELECT so.employee_id, so.shift_date, so.status, so.notes,
             e.badge_number, ${nameExpr} AS employee_name
      FROM shift_overrides so
      JOIN employees e ON so.employee_id = e.id
      WHERE 1=1
    `;
    const overrideParams: any[] = [];

    if (filters.employeeId) {
      overrideQuery += ' AND so.employee_id = ?';
      overrideParams.push(filters.employeeId);
    }
    if (filters.date) {
      overrideQuery += ' AND so.shift_date = ?';
      overrideParams.push(filters.date);
    } else {
      if (filters.startDate) {
        overrideQuery += ' AND so.shift_date >= ?';
        overrideParams.push(filters.startDate);
      }
      if (filters.endDate) {
        overrideQuery += ' AND so.shift_date <= ?';
        overrideParams.push(filters.endDate);
      }
    }

    const overrideRows = db.prepare(overrideQuery).all(...overrideParams) as any[];

    // Group punches & overrides by composite key: `${employee_id}_${date}` in local calendar timezone
    const dailyEmpMap = new Map<
      string,
      {
        employeeId: number;
        employeeName: string;
        badgeNumber: string;
        date: string;
        punches: any[];
        overrideStatus?: ShiftStatus;
        overrideNotes?: string;
      }
    >();

    for (const row of rows) {
      const dateStr = formatLocalDate(row.punched_at);
      const key = `${row.employee_id}_${dateStr}`;

      if (!dailyEmpMap.has(key)) {
        dailyEmpMap.set(key, {
          employeeId: row.employee_id,
          employeeName: row.employee_name,
          badgeNumber: row.badge_number,
          date: dateStr,
          punches: [],
        });
      }
      dailyEmpMap.get(key)!.punches.push(row);
    }

    for (const ov of overrideRows) {
      const key = `${ov.employee_id}_${ov.shift_date}`;
      if (!dailyEmpMap.has(key)) {
        dailyEmpMap.set(key, {
          employeeId: ov.employee_id,
          employeeName: ov.employee_name,
          badgeNumber: ov.badge_number,
          date: ov.shift_date,
          punches: [],
          overrideStatus: ov.status as ShiftStatus,
          overrideNotes: ov.notes,
        });
      } else {
        const entry = dailyEmpMap.get(key)!;
        entry.overrideStatus = ov.status as ShiftStatus;
        if (ov.notes) {
          entry.overrideNotes = ov.notes;
        }
      }
    }

    // Ensure all active employees appear on single-day queries or today's roster so absent employees show as OFF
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
      const empNameExpr = settings.lastNameOrder
        ? `(last_name || ' ' || first_name)`
        : `(first_name || ' ' || last_name)`;
      let empQuery = `
        SELECT id, badge_number, ${empNameExpr} AS employee_name
        FROM employees
        WHERE is_active = 1
      `;
      const empParams: any[] = [];
      if (filters.employeeId) {
        empQuery += ' AND id = ?';
        empParams.push(filters.employeeId);
      }
      empQuery += ' ORDER BY badge_number ASC';
      const activeEmployees = db.prepare(empQuery).all(...empParams) as any[];

      for (const dStr of datesToPopulateRoster) {
        for (const emp of activeEmployees) {
          const key = `${emp.id}_${dStr}`;
          if (!dailyEmpMap.has(key)) {
            dailyEmpMap.set(key, {
              employeeId: emp.id,
              employeeName: emp.employee_name,
              badgeNumber: emp.badge_number,
              date: dStr,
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

    for (const [key, group] of dailyEmpMap.entries()) {
      let firstInTime: string | null = null;
      let lastOutTime: string | null = null;
      let dayDurationMs = 0;
      let isCurrentlyIn = false;
      let currentInTime: string | null = null;

      for (const p of group.punches) {
        if (p.punch_type === 'IN') {
          if (!firstInTime) {
            firstInTime = p.punched_at;
          }
          currentInTime = p.punched_at;
          isCurrentlyIn = true;
        } else if (p.punch_type === 'OUT') {
          lastOutTime = p.punched_at;
          if (currentInTime) {
            const inDate = new Date(currentInTime).getTime();
            const outDate = new Date(p.punched_at).getTime();
            dayDurationMs += Math.max(0, outDate - inDate);
            currentInTime = null;
          }
          isCurrentlyIn = false;
        }
      }

      // Calculate consolidated net hours worked for this employee on this date
      const { hoursDecimal, formattedDuration } = PunchService.calculateWorkedHours(dayDurationMs);

      const hasPunches = firstInTime !== null || lastOutTime !== null;
      const isCompleted = !isCurrentlyIn && lastOutTime !== null;
      const isLate = firstInTime ? PunchService.isPunchLate(firstInTime, settings) : false;

      // Determine final ShiftStatus:
      // 1. Respect manual admin override if set
      // 2. If no Sign In and no Sign Out -> 'OFF'
      // 3. If Sign In was after 6:05 AM -> 'LATE' (remains 'LATE' even after Sign Out)
      // 4. If Sign Out completed -> 'COMPLETED'
      // 5. Otherwise actively working -> 'IN_PROGRESS'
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
        // Off or Vacation: 0 hours worked, not counted as active/completed shift
      } else if (isCompleted || status === 'COMPLETED') {
        completedCount++;
        totalHours += hoursDecimal;
      } else {
        inProgressCount++;
      }

      let displayDuration = '--';
      if (status === 'VACATION') {
        displayDuration = 'Vacation';
      } else if (status === 'OFF') {
        displayDuration = 'Off';
      } else if (hasCompletedHours) {
        displayDuration = formattedDuration;
      } else if (status === 'COMPLETED') {
        displayDuration = '0h 00m';
      } else {
        displayDuration = 'In Progress';
      }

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
        notes: group.overrideNotes || defaultNotes,
      });
    }

    // Sort newest date and badge number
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
   * Generates a CSV export of timecard shifts and hours worked for payroll processing,
   * applying standard payroll rounding for all employees:
   * - Regular Hours (Monday–Thursday): squared to 40 hours (10h/day standard)
   * - Friday Overtime: squared to 10 hours
   * - Saturday Overtime: squared to 7 hours
   */
  public static exportTimecardsCsv(filters: {
    employeeId?: number;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): string {
    const settings = SettingsService.getSettings();
    const useCsvRounder = settings.csvHourRounder !== false;
    const report = PunchService.getTimecards(filters);
    const allShiftsReport = PunchService.getTimecards({ employeeId: filters.employeeId });

    /**
     * Rounds a single shift's worked hours to standard whole payroll hours when Csv Hour Rounder is enabled:
     * - Saturday full shift (~6.0h to 8.5h) -> 7 hours
     * - Mon–Fri full shift (~9.0h to 11.5h) -> 10 hours
     * - Partial shifts -> rounded to nearest whole hour
     */
    const getStandardRoundedShiftHours = (hoursWorked: number, dateStr: string): number => {
      if (!hoursWorked || hoursWorked <= 0) return 0;
      if (!useCsvRounder) {
        return parseFloat(hoursWorked.toFixed(2));
      }
      const isSat = isSaturdayInZone(dateStr, DEFAULT_TIMEZONE);
      if (isSat && hoursWorked >= 6.0 && hoursWorked <= 8.5) {
        return 7;
      }
      if (!isSat && hoursWorked >= 9.0 && hoursWorked <= 11.5) {
        return 10;
      }
      return Math.round(hoursWorked);
    };

    /**
     * Computes an employee's weekly breakdown (Monday through Sunday).
     * When Csv Hour Rounder is active:
     * - regularHours: Monday–Thursday regular hours, squared/capped at 40h (e.g. 42.11h -> 40h)
     * - fridayOtHours: Friday overtime hours, squared to 10h for a standard Friday shift
     * - saturdayOtHours: Saturday overtime hours, squared to 7h for a standard Saturday shift
     */
    const getEmpWeekBreakdown = (
      employeeId: number,
      dateStr: string
    ): {
      regularHours: number;
      fridayOtHours: number;
      saturdayOtHours: number;
      totalOtHours: number;
      totalWeekHours: number;
      weekRangeLabel: string;
    } => {
      const { weekStart, weekEnd } = getWeekRange(dateStr);
      let rawMonThuSum = 0;
      let roundedMonThuSum = 0;
      let fridayHours = 0;
      let saturdayHours = 0;

      for (const sh of allShiftsReport.shifts) {
        if (sh.employeeId === employeeId && sh.date >= weekStart && sh.date <= weekEnd) {
          const hrs = sh.hoursWorked || 0;
          if (hrs <= 0) continue;

          const shiftHrs = getStandardRoundedShiftHours(hrs, sh.date);
          if (isSaturdayInZone(sh.date, DEFAULT_TIMEZONE)) {
            saturdayHours += shiftHrs;
          } else if (isFridayInZone(sh.date, DEFAULT_TIMEZONE)) {
            fridayHours += shiftHrs;
          } else {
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

      // Square Monday–Thursday regular hours to 40h whenever the employee completed the 40h regular schedule
      // (e.g. if unrounded minutes produced 42.11h, it squares cleanly to 40 regular hours)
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

    const formatCsvNum = (val: number): string =>
      useCsvRounder ? String(Math.round(val)) : val.toFixed(2);

    const statusLabels: Record<ShiftStatus, string> = {
      IN_PROGRESS: 'Working',
      LATE: 'Late',
      COMPLETED: 'Completed',
      OFF: 'Off',
      VACATION: 'Vacation',
    };

    const headers = [
      'Employee Name',
      'Badge Number',
      'Date',
      'Sign In (Clock In)',
      'Sign Out (Clock Out)',
      'Hours Worked',
      'Regular Hours',
      'Overtime Hours',
      'Week Hours (Mon-Sun)',
      'Week Period',
      'Status',
      'Notes',
    ];

    const rows = report.shifts.map((s) => {
      const inStr = s.clockInTime
        ? new Date(s.clockInTime).toLocaleTimeString('en-US', {
            timeZone: DEFAULT_TIMEZONE,
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          })
        : 'N/A';
      const outStr = s.clockOutTime
        ? new Date(s.clockOutTime).toLocaleTimeString('en-US', {
            timeZone: DEFAULT_TIMEZONE,
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          })
        : s.status === 'OFF' || s.status === 'VACATION'
        ? 'N/A'
        : 'Working (In Progress)';

      const roundedDayHours = getStandardRoundedShiftHours(s.hoursWorked, s.date);
      const isFri = isFridayInZone(s.date, DEFAULT_TIMEZONE);
      const isSat = isSaturdayInZone(s.date, DEFAULT_TIMEZONE);
      const dayRegularHours = isFri || isSat ? 0 : Math.min(10, roundedDayHours);
      const dayOvertimeHours = isFri || isSat ? roundedDayHours : Math.max(0, roundedDayHours - 10);

      const empWeek = getEmpWeekBreakdown(s.employeeId, s.date);

      return [
        `"${s.employeeName.replace(/"/g, '""')}"`,
        `"${s.badgeNumber}"`,
        `"${s.date}"`,
        `"${inStr}"`,
        `"${outStr}"`,
        formatCsvNum(roundedDayHours),
        formatCsvNum(dayRegularHours),
        formatCsvNum(dayOvertimeHours),
        formatCsvNum(empWeek.totalWeekHours),
        `"${empWeek.weekRangeLabel}"`,
        statusLabels[s.status] || s.status,
        `"${(s.notes || '').replace(/"/g, '""')}"`,
      ];
    });

    // Build per-employee standardized payroll summary (Regular 40h, Friday OT 10h, Saturday OT 7h, Total Week Hours)
    const refDateForWeek = filters.date || filters.startDate || formatLocalDate(new Date());
    const refWeek = getWeekRange(refDateForWeek);
    const employeeSummaryMap = new Map<
      number,
      {
        employeeName: string;
        badgeNumber: string;
        periodHours: number;
        regularHours: number;
        fridayOtHours: number;
        saturdayOtHours: number;
        totalOtHours: number;
        weekHours: number;
      }
    >();

    for (const s of report.shifts) {
      if (!employeeSummaryMap.has(s.employeeId)) {
        const empWeek = getEmpWeekBreakdown(s.employeeId, refDateForWeek);
        employeeSummaryMap.set(s.employeeId, {
          employeeName: s.employeeName,
          badgeNumber: s.badgeNumber,
          periodHours: 0,
          regularHours: empWeek.regularHours,
          fridayOtHours: empWeek.fridayOtHours,
          saturdayOtHours: empWeek.saturdayOtHours,
          totalOtHours: empWeek.totalOtHours,
          weekHours: empWeek.totalWeekHours,
        });
      }
      const entry = employeeSummaryMap.get(s.employeeId)!;
      entry.periodHours += getStandardRoundedShiftHours(s.hoursWorked || 0, s.date);
    }

    const sortedSummaries = Array.from(employeeSummaryMap.values()).sort((a, b) =>
      a.badgeNumber.localeCompare(b.badgeNumber)
    );

    let totalPeriodAll = 0;
    let totalRegularAll = 0;
    let totalFridayOtAll = 0;
    let totalSaturdayOtAll = 0;
    let totalOtAll = 0;
    let totalWeekAll = 0;

    const summaryLines: string[] = [
      '',
      useCsvRounder
        ? '"=== SUMMARY BY EMPLOYEE (STANDARD PAYROLL ROUNDING: 40H REGULAR / 10H FRI OT / 7H SAT OT) ==="'
        : '"=== SUMMARY BY EMPLOYEE (EXACT UNROUNDED HOURS) ==="',
      [
        'Employee Name',
        'Badge Number',
        'Selected Day / Period Hours',
        'Regular Hours (Standard 40h)',
        'Friday Overtime (Standard 10h)',
        'Saturday Overtime (Standard 7h)',
        'Total Overtime Hours',
        'Week Hours (Mon-Sun)',
        'Reference Week',
      ].join(','),
    ];

    for (const item of sortedSummaries) {
      totalPeriodAll += item.periodHours;
      totalRegularAll += item.regularHours;
      totalFridayOtAll += item.fridayOtHours;
      totalSaturdayOtAll += item.saturdayOtHours;
      totalOtAll += item.totalOtHours;
      totalWeekAll += item.weekHours;

      summaryLines.push(
        [
          `"${item.employeeName.replace(/"/g, '""')}"`,
          `"${item.badgeNumber}"`,
          formatCsvNum(item.periodHours),
          formatCsvNum(item.regularHours),
          formatCsvNum(item.fridayOtHours),
          formatCsvNum(item.saturdayOtHours),
          formatCsvNum(item.totalOtHours),
          formatCsvNum(item.weekHours),
          `"${refWeek.weekStart} to ${refWeek.weekEnd}"`,
        ].join(',')
      );
    }

    summaryLines.push(
      [
        '"TOTAL (ALL LISTED EMPLOYEES)"',
        '""',
        formatCsvNum(totalPeriodAll),
        formatCsvNum(totalRegularAll),
        formatCsvNum(totalFridayOtAll),
        formatCsvNum(totalSaturdayOtAll),
        formatCsvNum(totalOtAll),
        formatCsvNum(totalWeekAll),
        `"${refWeek.weekStart} to ${refWeek.weekEnd}"`,
      ].join(',')
    );

    return [headers.join(','), ...rows.map((r) => r.join(',')), ...summaryLines].join('\n');
  }

  /**
   * Generates raw punches CSV export.
   */
  public static exportToCsv(filters: {
    employeeId?: number;
    date?: string;
    startDate?: string;
    endDate?: string;
  }): string {
    const result = PunchService.getPunches({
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
  public static updatePunch(id: number, dto: UpdatePunchDTO): Punch {
    const existing = db.prepare(`
      SELECT p.id, p.employee_id, p.badge_number, p.punch_type, p.punched_at, p.raw_punched_at, p.notes,
             (e.first_name || ' ' || e.last_name) AS employee_name
      FROM punches p
      JOIN employees e ON p.employee_id = e.id
      WHERE p.id = ?
    `).get(id) as any;

    if (!existing) {
      throw new Error(`Punch record #${id} not found.`);
    }

    let employeeId = existing.employee_id;
    let badgeNumber = existing.badge_number;

    if (dto.employeeId && dto.employeeId !== existing.employee_id) {
      const emp = EmployeeService.getById(dto.employeeId);
      if (!emp) throw new Error(`Employee #${dto.employeeId} not found.`);
      employeeId = emp.id;
      badgeNumber = emp.badgeNumber;
    }

    const punchType = dto.punchType || existing.punch_type;
    const punchedAt = dto.punchedAt || existing.punched_at;
    const rawPunchedAt = dto.rawPunchedAt !== undefined ? dto.rawPunchedAt : (existing.raw_punched_at || existing.punched_at);
    const notes = dto.notes !== undefined ? dto.notes : existing.notes;

    db.prepare(`
      UPDATE punches
      SET employee_id = ?, badge_number = ?, punch_type = ?, punched_at = ?, raw_punched_at = ?, notes = ?
      WHERE id = ?
    `).run(employeeId, badgeNumber, punchType, punchedAt, rawPunchedAt, notes, id);

    const updated = db.prepare(`
      SELECT p.id, p.employee_id, p.badge_number, p.punch_type, p.punched_at, p.raw_punched_at, p.notes,
             (e.first_name || ' ' || e.last_name) AS employee_name
      FROM punches p
      JOIN employees e ON p.employee_id = e.id
      WHERE p.id = ?
    `).get(id) as any;

    const punch: Punch = {
      id: updated.id,
      employeeId: updated.employee_id,
      badgeNumber: updated.badge_number,
      employeeName: updated.employee_name,
      punchType: updated.punch_type as PunchType,
      punchedAt: updated.punched_at,
      rawPunchedAt: updated.raw_punched_at || updated.punched_at,
      notes: updated.notes,
    };

    SSEService.broadcast('PUNCH_UPDATED', { punch });

    return punch;
  }

  /**
   * Updates or synchronizes a daily timecard shift (Clock In / Clock Out / Status / Notes) for an employee.
   */
  public static updateShift(dto: UpdateShiftDTO): TimecardShift {
    const { employeeId, date, clockInTime, clockOutTime, status, notes } = dto;

    const employee = EmployeeService.getById(employeeId);
    if (!employee) {
      throw new Error(`Employee #${employeeId} not found.`);
    }

    // Enforce Option B rule: Future dates only allow scheduling 'OFF' or 'VACATION' (no Sign In / Sign Out hours)
    const todayDateStr = formatLocalDate(new Date());
    const isFutureDate = date > todayDateStr;
    if (isFutureDate) {
      if ((status && status !== 'OFF' && status !== 'VACATION') || clockInTime || clockOutTime) {
        throw new Error(
          'Future dates only allow scheduling Off or Vacation status. Sign In and Sign Out times cannot be recorded for future dates.'
        );
      }
    }

    const { startIso: dayStart, endIso: dayEnd } = getLocalDayRange(date);

    // Fetch existing punches for this employee on this date
    const dayPunches = db.prepare(`
      SELECT id, punch_type, punched_at, notes
      FROM punches
      WHERE employee_id = ? AND punched_at >= ? AND punched_at <= ?
      ORDER BY punched_at ASC
    `).all(employeeId, dayStart, dayEnd) as any[];

    const inPunch = dayPunches.find((p) => p.punch_type === 'IN');
    const outPunch = dayPunches.find((p) => p.punch_type === 'OUT');

    const upsertOverrideStmt = db.prepare(`
      INSERT INTO shift_overrides (employee_id, shift_date, status, notes, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(employee_id, shift_date)
      DO UPDATE SET status = excluded.status, notes = excluded.notes, updated_at = CURRENT_TIMESTAMP
    `);

    const updateTransaction = db.transaction(() => {
      // If status is explicitly set to OFF or VACATION, remove day punches and persist override
      if (status === 'OFF' || status === 'VACATION') {
        db.prepare(`
          DELETE FROM punches
          WHERE employee_id = ? AND punched_at >= ? AND punched_at <= ?
        `).run(employeeId, dayStart, dayEnd);

        upsertOverrideStmt.run(
          employeeId,
          date,
          status,
          notes || (status === 'VACATION' ? 'Vacation' : 'Off')
        );
        return;
      }

      // 1. Handle Clock In Time
      if (clockInTime) {
        if (inPunch) {
          db.prepare('UPDATE punches SET punched_at = ?, notes = ? WHERE id = ?').run(
            clockInTime,
            notes || inPunch.notes,
            inPunch.id
          );
        } else {
          db.prepare(`
            INSERT INTO punches (employee_id, badge_number, punch_type, punched_at, notes)
            VALUES (?, ?, 'IN', ?, ?)
          `).run(employee.id, employee.badgeNumber, clockInTime, notes || 'Sign In');
        }
      } else if (clockInTime === '') {
        if (inPunch) {
          db.prepare('DELETE FROM punches WHERE id = ?').run(inPunch.id);
        }
      }

      // 2. Handle Clock Out Time
      if (clockOutTime && status !== 'IN_PROGRESS') {
        if (outPunch) {
          db.prepare('UPDATE punches SET punched_at = ?, notes = ? WHERE id = ?').run(
            clockOutTime,
            notes || outPunch.notes,
            outPunch.id
          );
        } else {
          db.prepare(`
            INSERT INTO punches (employee_id, badge_number, punch_type, punched_at, notes)
            VALUES (?, ?, 'OUT', ?, ?)
          `).run(employee.id, employee.badgeNumber, clockOutTime, notes || 'Sign Out');
        }
      } else if (clockOutTime === null || clockOutTime === '' || status === 'IN_PROGRESS') {
        // If clockOutTime is explicitly cleared or status is set to Working (IN_PROGRESS), delete OUT punch
        if (outPunch) {
          db.prepare('DELETE FROM punches WHERE id = ?').run(outPunch.id);
        }
      }

      // 3. Persist manual status selection if provided
      if (status) {
        upsertOverrideStmt.run(employeeId, date, status, notes || null);
      }
    });

    updateTransaction();

    // Query refreshed shift details for this day
    const report = PunchService.getTimecards({ employeeId, date });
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
  public static deletePunch(id: number): boolean {
    const result = db.prepare('DELETE FROM punches WHERE id = ?').run(id);
    const success = result.changes > 0;
    if (success) {
      SSEService.broadcast('PUNCH_DELETED', { punchId: id });
    }
    return success;
  }

  /**
   * Resets all historical punches and timecards to start a brand new payroll work cycle.
   * Preserves all 13 employee accounts, badges, and PINs.
   */
  public static resetAllPunches(): { deletedCount: number; resetAt: string } {
    const info = db.prepare('DELETE FROM punches').run();
    db.prepare('DELETE FROM shift_overrides').run();
    const now = new Date().toISOString();
    SSEService.broadcast('PUNCH_RESET', { resetAt: now });
    return {
      deletedCount: info.changes,
      resetAt: now,
    };
  }
}
