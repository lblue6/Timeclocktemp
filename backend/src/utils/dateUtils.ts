import { PunchType, PunchRoundingConfig } from '../types';

/**
 * =============================================================================
 * Date and Time Utilities for Employee Time Clock System
 * =============================================================================
 * Ensures consistent, timezone-aware calendar day boundaries (00:00:00 to 23:59:59)
 * for daily shifts, punch queries, payroll reports, and week calculations.
 * =============================================================================
 */

/**
 * Formats a Date object, ISO string, or timestamp to a local calendar date string 'YYYY-MM-DD'.
 */
export function formatLocalDate(dateInput: Date | string | number = new Date()): string {
  const d = typeof dateInput === 'object' ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    return '';
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the exact UTC ISO start (00:00:00.000) and end (23:59:59.999) timestamps
 * for a given local calendar day (or today if no date is provided).
 *
 * @param dateInput Optional 'YYYY-MM-DD' string, ISO string, or Date object.
 */
export function getLocalDayRange(dateInput?: string | Date): {
  startIso: string;
  endIso: string;
  localDateStr: string;
} {
  let year: number;
  let month: number;
  let day: number;

  if (!dateInput) {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth();
    day = now.getDate();
  } else if (typeof dateInput === 'string') {
    const cleanStr = dateInput.split('T')[0];
    const parts = cleanStr.split('-');
    if (parts.length === 3) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10) - 1;
      day = parseInt(parts[2], 10);
    } else {
      const d = new Date(dateInput);
      year = d.getFullYear();
      month = d.getMonth();
      day = d.getDate();
    }
  } else {
    year = dateInput.getFullYear();
    month = dateInput.getMonth();
    day = dateInput.getDate();
  }

  const start = new Date(year, month, day, 0, 0, 0, 0);
  const end = new Date(year, month, day, 23, 59, 59, 999);
  const localDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    localDateStr,
  };
}

/**
 * Computes the start (Monday) and end (Sunday) local date strings ('YYYY-MM-DD')
 * for the work week containing the given date.
 */
export function getWeekRange(dateInput?: string | Date): { weekStart: string; weekEnd: string } {
  let d: Date;
  if (!dateInput) {
    d = new Date();
  } else if (typeof dateInput === 'string') {
    const clean = dateInput.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
    } else {
      d = new Date(dateInput);
    }
  } else {
    d = new Date(dateInput);
  }

  const day = d.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const diffToMonday = (day === 0 ? -6 : 1) - day;

  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  return {
    weekStart: formatLocalDate(monday),
    weekEnd: formatLocalDate(sunday),
  };
}

export interface PunchRoundingResult {
  effectiveDate: Date;
  effectiveIso: string;
  isRounded: boolean;
  targetTimeStr?: string;
}

/**
 * Applies punch time rounding and grace window rules according to system configuration.
 *
 * Example:
 * - Shift Start: 06:00, Early Grace: 10m, Late Grace: 5m
 *   A punch between 05:50 and 06:05 snaps to 06:00:00.000.
 * - Shift End: 16:30, Early Grace: 5m, Late Grace: 10m
 *   A punch between 16:25 and 16:40 snaps to 16:30:00.000.
 */
export function applyPunchRounding(
  dateInput: Date | string,
  punchType: PunchType,
  config: PunchRoundingConfig
): PunchRoundingResult {
  const actualDate = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (!config.enablePunchRounding || isNaN(actualDate.getTime())) {
    return {
      effectiveDate: actualDate,
      effectiveIso: actualDate.toISOString(),
      isRounded: false,
    };
  }

  const year = actualDate.getFullYear();
  const month = actualDate.getMonth();
  const day = actualDate.getDate();

  let targetTimeString = '';
  let earlyGraceMinutes = 0;
  let lateGraceMinutes = 0;

  if (punchType === 'IN') {
    targetTimeString = config.shiftStartTime || '06:00';
    earlyGraceMinutes = Math.max(0, config.signInEarlyGraceMinutes || 0);
    lateGraceMinutes = Math.max(0, config.signInLateGraceMinutes || 0);
  } else if (punchType === 'OUT') {
    targetTimeString = config.shiftEndTime || '16:30';
    earlyGraceMinutes = Math.max(0, config.signOutEarlyGraceMinutes || 0);
    lateGraceMinutes = Math.max(0, config.signOutLateGraceMinutes || 0);
  } else {
    return {
      effectiveDate: actualDate,
      effectiveIso: actualDate.toISOString(),
      isRounded: false,
    };
  }

  const [targetHourStr, targetMinuteStr] = targetTimeString.split(':');
  const targetHour = parseInt(targetHourStr, 10) || 0;
  const targetMinute = parseInt(targetMinuteStr, 10) || 0;

  // Target Date object on today's local date
  const targetDate = new Date(year, month, day, targetHour, targetMinute, 0, 0);
  const windowStartDate = new Date(targetDate.getTime() - earlyGraceMinutes * 60 * 1000);
  const windowEndDate = new Date(targetDate.getTime() + lateGraceMinutes * 60 * 1000);

  const actualTime = actualDate.getTime();

  // If actual punch falls within [windowStartDate, windowEndDate] inclusive
  if (actualTime >= windowStartDate.getTime() && actualTime <= windowEndDate.getTime()) {
    return {
      effectiveDate: targetDate,
      effectiveIso: targetDate.toISOString(),
      isRounded: true,
      targetTimeStr: targetTimeString,
    };
  }

  return {
    effectiveDate: actualDate,
    effectiveIso: actualDate.toISOString(),
    isRounded: false,
  };
}
