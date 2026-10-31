import { PunchType, PunchRoundingConfig } from '../types';

/**
 * =============================================================================
 * Date and Time Utilities for Employee Time Clock System
 * =============================================================================
 * Ensures consistent, business-timezone-aware calendar day boundaries (00:00:00 to 23:59:59)
 * for daily shifts, punch queries, payroll reports, and week calculations, regardless
 * of host server OS timezone (e.g. UTC containers in Docker / Fly.io).
 * =============================================================================
 */

export const DEFAULT_TIMEZONE = process.env.APP_TIMEZONE || 'America/Chicago';

/**
 * Extracts calendar date and time parts in the specified business timezone.
 */
export function getZonedDateParts(
  dateInput: Date | string | number = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
} {
  const d = typeof dateInput === 'object' && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    const now = new Date();
    return getZonedDateParts(now, timeZone);
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });

  const parts = formatter.formatToParts(d);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = parseInt(part.value, 10);
    }
  }

  const hour = (map.hour === 24 ? 0 : map.hour) || 0;

  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute || 0,
    second: map.second || 0,
    millisecond: d.getUTCMilliseconds(),
  };
}

/**
 * Converts specific local calendar date and time components in the business timezone
 * into an exact UTC Date instance.
 */
export function zonedTimeToUtc(
  year: number,
  month: number, // 1-12
  day: number,
  hour: number = 0,
  minute: number = 0,
  second: number = 0,
  millisecond: number = 0,
  timeZone: string = DEFAULT_TIMEZONE
): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millisecond));
  const zParts = getZonedDateParts(utcGuess, timeZone);
  const zonedGuess = new Date(
    Date.UTC(zParts.year, zParts.month - 1, zParts.day, zParts.hour, zParts.minute, zParts.second, millisecond)
  );
  const offsetMs = utcGuess.getTime() - zonedGuess.getTime();
  return new Date(utcGuess.getTime() + offsetMs);
}

/**
 * Formats a Date object, ISO string, or timestamp to a local calendar date string 'YYYY-MM-DD'
 * evaluated in the business timezone.
 */
export function formatLocalDate(
  dateInput: Date | string | number = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const d = typeof dateInput === 'object' && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    return '';
  }
  const parts = getZonedDateParts(d, timeZone);
  const year = parts.year;
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the exact UTC ISO start (00:00:00.000) and end (23:59:59.999) timestamps
 * for a given local calendar day in the business timezone.
 *
 * @param dateInput Optional 'YYYY-MM-DD' string, ISO string, or Date object.
 * @param timeZone Target business timezone (defaults to America/Chicago).
 */
export function getLocalDayRange(
  dateInput?: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): {
  startIso: string;
  endIso: string;
  localDateStr: string;
} {
  let year: number;
  let month: number;
  let day: number;

  if (!dateInput) {
    const parts = getZonedDateParts(new Date(), timeZone);
    year = parts.year;
    month = parts.month;
    day = parts.day;
  } else if (typeof dateInput === 'string') {
    const cleanStr = dateInput.split('T')[0];
    const parts = cleanStr.split('-');
    if (parts.length === 3) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      day = parseInt(parts[2], 10);
    } else {
      const zParts = getZonedDateParts(new Date(dateInput), timeZone);
      year = zParts.year;
      month = zParts.month;
      day = zParts.day;
    }
  } else {
    const zParts = getZonedDateParts(dateInput, timeZone);
    year = zParts.year;
    month = zParts.month;
    day = zParts.day;
  }

  const startUtc = zonedTimeToUtc(year, month, day, 0, 0, 0, 0, timeZone);
  const endUtc = zonedTimeToUtc(year, month, day, 23, 59, 59, 999, timeZone);
  const localDateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    startIso: startUtc.toISOString(),
    endIso: endUtc.toISOString(),
    localDateStr,
  };
}

/**
 * Computes the start (Monday) and end (Sunday) local date strings ('YYYY-MM-DD')
 * for the work week containing the given date in the business timezone.
 */
export function getWeekRange(
  dateInput?: string | Date,
  timeZone: string = DEFAULT_TIMEZONE
): { weekStart: string; weekEnd: string } {
  let d: Date;
  if (!dateInput) {
    d = new Date();
  } else if (typeof dateInput === 'string') {
    const clean = dateInput.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) {
      d = zonedTimeToUtc(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10), 12, 0, 0, 0, timeZone);
    } else {
      d = new Date(dateInput);
    }
  } else {
    d = new Date(dateInput);
  }

  const parts = getZonedDateParts(d, timeZone);
  // Reconstruct noon in business timezone to avoid DST edge boundaries
  const localMidday = zonedTimeToUtc(parts.year, parts.month, parts.day, 12, 0, 0, 0, timeZone);
  const dayOfWeek = localMidday.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const diffToMonday = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;

  const monday = new Date(localMidday.getTime() + diffToMonday * 86400000);
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  return {
    weekStart: formatLocalDate(monday, timeZone),
    weekEnd: formatLocalDate(sunday, timeZone),
  };
}

export interface PunchRoundingResult {
  effectiveDate: Date;
  effectiveIso: string;
  isRounded: boolean;
  targetTimeStr?: string;
}

/**
 * Determines whether the given Date, ISO timestamp, or 'YYYY-MM-DD' string falls on a Friday
 * in the specified business timezone.
 */
export function isFridayInZone(
  dateInput: Date | string,
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay() === 5;
  }

  const parts = getZonedDateParts(dateInput, timeZone);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay() === 5;
}

/**
 * Determines whether the given Date, ISO timestamp, or 'YYYY-MM-DD' string falls on a Saturday
 * in the specified business timezone.
 */
export function isSaturdayInZone(
  dateInput: Date | string,
  timeZone: string = DEFAULT_TIMEZONE
): boolean {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay() === 6;
  }

  const parts = getZonedDateParts(dateInput, timeZone);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay() === 6;
}

/**
 * Applies punch time rounding and grace window rules according to system configuration,
 * evaluated against the local business schedule in America/Chicago.
 *
 * Schedule Rules:
 * - Monday to Friday:
 *   - Shift Start: 06:00 (default), Early Arrival Window (up to 30m early), Late Grace: 5m -> snaps to 06:00
 *   - Shift End: 16:30 (default), Early Grace: 5m, Late Departure Window (up to 30m after) -> snaps to 16:30
 * - Saturday:
 *   - Shift Start: 05:00 (default), Early Arrival Window (up to 30m early), Late Grace: 5m -> snaps to 05:00
 *   - Shift End: 12:00 (default), Early Grace: 5m, Late Departure Window (up to 30m after) -> snaps to 12:00
 */
export function applyPunchRounding(
  dateInput: Date | string,
  punchType: PunchType,
  config: PunchRoundingConfig,
  timeZone: string = DEFAULT_TIMEZONE
): PunchRoundingResult {
  const actualDate = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (!config.enablePunchRounding || isNaN(actualDate.getTime())) {
    return {
      effectiveDate: actualDate,
      effectiveIso: actualDate.toISOString(),
      isRounded: false,
    };
  }

  const parts = getZonedDateParts(actualDate, timeZone);
  const year = parts.year;
  const month = parts.month;
  const day = parts.day;
  const isSaturday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay() === 6;

  let targetTimeString = '';
  let earlyGraceMinutes = 0;
  let lateGraceMinutes = 0;

  if (punchType === 'IN') {
    targetTimeString = isSaturday
      ? config.saturdayShiftStartTime || '05:00'
      : config.shiftStartTime || '06:00';
    earlyGraceMinutes = Math.max(0, config.signInEarlyGraceMinutes || 0);
    lateGraceMinutes = Math.max(0, config.signInLateGraceMinutes || 0);
  } else if (punchType === 'OUT') {
    targetTimeString = isSaturday
      ? config.saturdayShiftEndTime || '12:00'
      : config.shiftEndTime || '16:30';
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

  // Target Date in business timezone mapped to exact UTC Date
  const targetDate = zonedTimeToUtc(year, month, day, targetHour, targetMinute, 0, 0, timeZone);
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
