import { MobilePayHistoryItem, MobilePayHistoryResponse } from '../types';

export interface TaxBreakdown {
  fitwh: number;
  med: number;
  soc: number;
  il: number;
  total: number;
}

export interface ComputedPayBreakdown {
  hourlyRate: number;
  overtimeRate: number;
  regularHours: number;
  overtimeHours: number;
  totalHours: number;
  regularPay: number;
  overtimePay: number;
  grossPay: number;
  deductions: number;
  taxes: TaxBreakdown;
  netPay: number;
  payDateFormatted: string;
  payDateShort: string;
  periodFormatted: string;
  receiptNumber: string;
}

// Default fallback hourly rate when an employee does not yet have a rate configured
const DEFAULT_FALLBACK_RATE = 18.0;

// Standard Illinois / Federal estimated withholding ratios for informational pay statements
const TAX_RATES = {
  fitwh: 0.1074, // Federal income tax withholding (~10.74%)
  med: 0.0145,   // Medicare (1.45%)
  soc: 0.062,    // Social Security (6.20%)
  il: 0.0495,    // Illinois state flat income tax (4.95%)
};

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Formats an ISO YYYY-MM-DD date string into a long human-readable label (e.g. "November 25, 2026").
 */
export function formatLongDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString('en-US', { month: 'long', day: '2-digit', year: 'numeric' });
}

/**
 * Formats an ISO YYYY-MM-DD date string into MM/DD/YYYY.
 */
export function formatShortSlashDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  return `${String(parts[1]).padStart(2, '0')}/${String(parts[2]).padStart(2, '0')}/${parts[0]}`;
}

/**
 * Adds a number of calendar days to an ISO YYYY-MM-DD date string.
 */
function addDays(isoDate: string, days: number): string {
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Calculates the next upcoming Wednesday payday formatted as "Wednesday, Dec 02".
 */
export function getNextPaydayLabel(referenceDate: Date = new Date()): string {
  const next = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  // Target Wednesday (3). If today is Wednesday, advance 7 days to next Wednesday.
  const currentDay = next.getDay();
  const daysUntilWednesday = (3 - currentDay + 7) % 7 || 7;
  next.setDate(next.getDate() + daysUntilWednesday);

  return next.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: '2-digit',
  });
}

/**
 * Formats a numeric amount as US currency (e.g. "$1,184.69").
 */
export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Generates a deterministic receipt reference number from a pay period ID.
 */
function buildReceiptNumber(itemId: string, periodEnd: string): string {
  const digits = `${periodEnd.replace(/\D/g, '')}${itemId.replace(/\D/g, '')}`;
  const hash = Array.from(itemId + periodEnd).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 1000000, 140900);
  return `1409${String(hash).padStart(6, '0').slice(-6)}${digits.slice(-0)}`;
}

/**
 * Computes taxes, deductions, and net wages for a given gross amount.
 */
function computeTaxAndNet(grossPay: number, hasDeductions: boolean): {
  deductions: number;
  taxes: TaxBreakdown;
  netPay: number;
} {
  if (grossPay <= 0) {
    return {
      deductions: 0,
      taxes: { fitwh: 0, med: 0, soc: 0, il: 0, total: 0 },
      netPay: 0,
    };
  }

  const fitwh = round2(grossPay * TAX_RATES.fitwh);
  const med = round2(grossPay * TAX_RATES.med);
  const soc = round2(grossPay * TAX_RATES.soc);
  const il = round2(grossPay * TAX_RATES.il);
  const totalTaxes = round2(fitwh + med + soc + il);

  // Informational standard deduction only when gross comfortably exceeds threshold
  const deductions = hasDeductions && grossPay >= 300 ? round2(Math.min(100, grossPay * 0.05)) : 0;
  const netPay = round2(Math.max(0, grossPay - totalTaxes - deductions));

  return {
    deductions,
    taxes: { fitwh, med, soc, il, total: totalTaxes },
    netPay,
  };
}

/**
 * Builds a complete, structured pay breakdown for a single pay stub item.
 */
export function buildPayStubBreakdown(item: MobilePayHistoryItem): ComputedPayBreakdown {
  const hourlyRate = item.hourlyRate && item.hourlyRate > 0 ? item.hourlyRate : DEFAULT_FALLBACK_RATE;
  const overtimeRate =
    item.overtimeRate && item.overtimeRate > 0 ? item.overtimeRate : round2(hourlyRate * 1.5);

  const regularHours = round2(item.regularHours);
  const overtimeHours = round2(item.overtimeHours);
  const totalHours = round2(regularHours + overtimeHours);

  const regularPay = round2(regularHours * hourlyRate);
  const overtimePay = round2(overtimeHours * overtimeRate);
  const grossPay = item.grossPay !== null ? round2(item.grossPay) : round2(regularPay + overtimePay);

  const { deductions, taxes, netPay } = computeTaxAndNet(grossPay, true);

  // Use official paidAt when available; otherwise standard 3 days after periodEnd (Wednesday)
  const payDateIso = item.paidAt ? item.paidAt.slice(0, 10) : addDays(item.periodEnd, 3);

  return {
    hourlyRate,
    overtimeRate,
    regularHours,
    overtimeHours,
    totalHours,
    regularPay,
    overtimePay,
    grossPay,
    deductions,
    taxes,
    netPay,
    payDateFormatted: formatLongDate(payDateIso),
    payDateShort: formatShortSlashDate(payDateIso),
    periodFormatted: `${formatShortSlashDate(item.periodStart)} - ${formatShortSlashDate(item.periodEnd)}`,
    receiptNumber: buildReceiptNumber(item.id, item.periodEnd),
  };
}

/**
 * Aggregates Year-to-Date totals across all pay history items.
 */
export function buildYtdBreakdown(data: MobilePayHistoryResponse): ComputedPayBreakdown {
  const breakdowns = data.items.map(buildPayStubBreakdown);

  const regularHours = round2(breakdowns.reduce((sum, b) => sum + b.regularHours, 0));
  const overtimeHours = round2(breakdowns.reduce((sum, b) => sum + b.overtimeHours, 0));
  const totalHours = round2(regularHours + overtimeHours);
  const regularPay = round2(breakdowns.reduce((sum, b) => sum + b.regularPay, 0));
  const overtimePay = round2(breakdowns.reduce((sum, b) => sum + b.overtimePay, 0));
  const grossPay = round2(breakdowns.reduce((sum, b) => sum + b.grossPay, 0));
  const deductions = round2(breakdowns.reduce((sum, b) => sum + b.deductions, 0));
  const fitwh = round2(breakdowns.reduce((sum, b) => sum + b.taxes.fitwh, 0));
  const med = round2(breakdowns.reduce((sum, b) => sum + b.taxes.med, 0));
  const soc = round2(breakdowns.reduce((sum, b) => sum + b.taxes.soc, 0));
  const il = round2(breakdowns.reduce((sum, b) => sum + b.taxes.il, 0));
  const totalTaxes = round2(fitwh + med + soc + il);
  const netPay = round2(breakdowns.reduce((sum, b) => sum + b.netPay, 0));

  const latest = breakdowns[0];
  const currentYear = new Date().getFullYear();

  return {
    hourlyRate: latest?.hourlyRate ?? DEFAULT_FALLBACK_RATE,
    overtimeRate: latest?.overtimeRate ?? round2(DEFAULT_FALLBACK_RATE * 1.5),
    regularHours,
    overtimeHours,
    totalHours,
    regularPay,
    overtimePay,
    grossPay,
    deductions,
    taxes: { fitwh, med, soc, il, total: totalTaxes },
    netPay,
    payDateFormatted: `Year-to-Date (${currentYear})`,
    payDateShort: `YTD ${currentYear}`,
    periodFormatted: `01/01/${currentYear} - Present`,
    receiptNumber: latest?.receiptNumber ?? '1409000000',
  };
}
