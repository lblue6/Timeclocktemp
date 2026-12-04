export type BranchType = 'HQ' | 'BRANCH' | 'ONSITE';

export type AdminRole = 'CORPORATE_ADMIN' | 'BRANCH_MANAGER';

export interface AdminSession {
  id: number;
  username: string;
  displayName: string;
  role: AdminRole;
  branchId: number | null;
  branchCode: string | null;
  branchName: string | null;
}

export interface AdminUserPublic {
  id: number;
  username: string;
  displayName: string;
  role: AdminRole;
  branchId?: number | null;
  branchCode?: string | null;
  branchName?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAdminUserInput {
  username: string;
  displayName: string;
  pin: string;
  role: AdminRole;
  branchId?: number | null;
  isActive?: boolean;
}

export interface UpdateAdminUserInput {
  displayName?: string;
  pin?: string;
  role?: AdminRole;
  branchId?: number | null;
  isActive?: boolean;
}

export interface Branch {
  id: number;
  code: string;
  name: string;
  type: BranchType;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBranchInput {
  code: string;
  name: string;
  type?: BranchType;
  city?: string;
  state?: string;
  address?: string;
  isActive?: boolean;
}

export interface UpdateBranchInput {
  code?: string;
  name?: string;
  type?: BranchType;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface Employee {
  id: number;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  department: string;
  industry: string;
  role: string;
  workArea: string;
  homeBranchId?: number | null;
  homeBranchCode?: string | null;
  homeBranchName?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeInput {
  badgeNumber: string;
  pin: string;
  firstName: string;
  lastName: string;
  department?: string;
  industry?: string;
  role?: string;
  workArea?: string;
  homeBranchId?: number | null;
  isActive?: boolean;
}

export interface UpdateEmployeeInput {
  badgeNumber?: string;
  pin?: string;
  firstName?: string;
  lastName?: string;
  department?: string;
  industry?: string;
  role?: string;
  workArea?: string;
  homeBranchId?: number | null;
  isActive?: boolean;
}

export type PunchType = 'IN' | 'OUT' | 'PUNCH';

export interface Punch {
  id: number;
  employeeId: number;
  badgeNumber: string;
  employeeName?: string;
  punchType: PunchType;
  punchedAt: string;
  rawPunchedAt?: string;
  notes?: string;
}

export interface UpdatePunchInput {
  employeeId?: number;
  badgeNumber?: string;
  punchType?: PunchType;
  punchedAt?: string;
  rawPunchedAt?: string;
  notes?: string;
}

export type ShiftStatus = 'IN_PROGRESS' | 'LATE' | 'COMPLETED' | 'OFF' | 'VACATION';

export interface UpdateTimecardShiftInput {
  employeeId: number;
  date: string;
  clockInTime?: string;
  clockOutTime?: string;
  status?: ShiftStatus;
  branchId?: number | null;
  workArea?: string | null;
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

export interface TimecardReportResult {
  shifts: TimecardShift[];
  totalHours: number;
  completedShiftsCount: number;
  inProgressCount: number;
}

export type DeviceRole = 'KIOSK' | 'ADMIN';

export interface AuthorizedDevice {
  id: number;
  deviceId: string;
  deviceName: string;
  deviceRole: DeviceRole;
  branchId?: number | null;
  branchCode?: string | null;
  branchName?: string | null;
  ipAddress?: string;
  userAgent?: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface SystemSettings {
  companyName: string;
  punchSuccessTimeoutSeconds: number;
  allowSelfPinChange: boolean;
  duplicatePunchThresholdSeconds: number;
  requireDeviceAuthorization: boolean;
  lockDeviceRegistration: boolean;
  operatingMode?: 'kiosk' | 'admin';
  kioskPairingCode: string;
  // Punch Time Rounding & Grace Windows
  enablePunchRounding: boolean;
  shiftStartTime: string;
  signInEarlyGraceMinutes: number;
  signInLateGraceMinutes: number;
  shiftEndTime: string;
  signOutEarlyGraceMinutes: number;
  signOutLateGraceMinutes: number;
  saturdayShiftStartTime?: string;
  saturdayShiftEndTime?: string;
  csvHourRounder?: boolean;
  lastNameOrder?: boolean;
  punchSound?: boolean;
}

export type SupportedLanguage = 'en' | 'es' | 'fr';
