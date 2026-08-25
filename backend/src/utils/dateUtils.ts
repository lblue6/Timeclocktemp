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
