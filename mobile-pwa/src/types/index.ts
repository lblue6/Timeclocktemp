/**
 * Domain types and API contracts for the Surestaff Mobile Employee PWA.
 */

export type SupportedLanguage = 'en' | 'es' | 'fr';

export type MobileView = 'dashboard' | 'timesheets' | 'pay-history' | 'profile' | 'security';

export type ShiftStatus = 'IN_PROGRESS' | 'LATE' | 'COMPLETED' | 'OFF' | 'VACATION';

export interface EmployeePublic {
  id: number;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  department: string;
  industry?: string;
  role: string;
  workArea?: string;
  homeBranchId?: number | null;
  homeBranchCode?: string | null;
  homeBranchName?: string | null;
  isActive: boolean;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  hourlyRate?: number | null;
  overtimeRate?: number | null;
  hireDate?: string | null;
  emergencyContact?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Punch {
  id: number;
  employeeId: number;
  badgeNumber: string;
  employeeName?: string;
  punchType: 'IN' | 'OUT' | 'PUNCH';
  punchedAt: string;
  rawPunchedAt?: string;
  notes?: string;
}

export interface TimecardShift {
  id: string;
  employeeId: number;
  employeeName: string;
  badgeNumber: string;
  date: string;
  clockInTime: string;
  clockOutTime?: string;
  hoursWorked: number;
  formattedDuration: string;
  status: ShiftStatus;
  branchId?: number | null;
  branchCode?: string | null;
  branchName?: string | null;
  clientCompany?: string | null;
  workArea?: string | null;
  notes?: string;
}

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

export interface MobilePayHistoryResponse {
  items: MobilePayHistoryItem[];
  ytdSummary: {
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    totalGrossPay: number | null;
  };
}

export interface MobileProfileResponse {
  companyName: string;
  allowSelfPinChange: boolean;
  employee: EmployeePublic;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  employee: EmployeePublic;
}
