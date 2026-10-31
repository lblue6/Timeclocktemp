/**
 * =============================================================================
 * Date Utilities for Frontend (Time Clock & Admin Dashboard)
 * =============================================================================
 * Provides clean local date formatting ('YYYY-MM-DD') without UTC offset issues.
 * =============================================================================
 */

/**
 * Formats a Date object, ISO string, or timestamp into a local calendar date string 'YYYY-MM-DD'.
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
 * Steps a 'YYYY-MM-DD' date string forward or backward by the specified number of days.
 */
export function stepLocalDate(dateStr: string, daysOffset: number): string {
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length !== 3) {
    return dateStr;
  }
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return formatLocalDate(d);
}

/**
 * Formats an ISO string to a datetime-local input string (YYYY-MM-DDTHH:mm).
 */
export function formatToDateTimeLocal(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const YYYY = d.getFullYear();
  const MM = (d.getMonth() + 1).toString().padStart(2, '0');
  const DD = d.getDate().toString().padStart(2, '0');
  const HH = d.getHours().toString().padStart(2, '0');
  const mm = d.getMinutes().toString().padStart(2, '0');
  return `${YYYY}-${MM}-${DD}T${HH}:${mm}`;
}

/**
 * Helper to extract HH:mm local format from an ISO string.
 */
export function formatToTimeInput(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Computes the Monday-through-Sunday week boundaries ('YYYY-MM-DD') and a human-readable
 * short range label (e.g., 'Oct 19 – Oct 25') for any given 'YYYY-MM-DD' date string.
 */
export function getWeekDateRange(
  dateStr?: string,
  locale: string = 'en-US'
): {
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
} {
  const baseStr = dateStr && dateStr.trim() ? dateStr.split('T')[0] : formatLocalDate();
  const parts = baseStr.split('-');

  const refDate =
    parts.length === 3
      ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0)
      : new Date();

  const dayOfWeek = refDate.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(refDate);
  monday.setDate(refDate.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const weekStart = formatLocalDate(monday);
  const weekEnd = formatLocalDate(sunday);

  const startFormatted = monday.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  const endFormatted = sunday.toLocaleDateString(locale, { month: 'short', day: 'numeric' });

  return {
    weekStart,
    weekEnd,
    weekLabel: `${startFormatted} – ${endFormatted}`,
  };
}
