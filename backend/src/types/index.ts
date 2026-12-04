/**
 * Data models and DTOs for the Employee Time Clock, Management System & Mobile PWA (v2.0).
 * Adheres to strict typing and Clean Architecture principles.
 */

export type BranchType = 'HQ' | 'BRANCH' | 'ONSITE';

export type AdminRole = 'CORPORATE_ADMIN' | 'BRANCH_MANAGER';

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

export interface AdminSession {
  id: number;
  username: string;
  displayName: string;
  role: AdminRole;
  branchId: number | null;
  branchCode: string | null;
  branchName: string | null;
}

export interface CreateAdminUserDTO {
  username: string;
  displayName: string;
  pin: string;
  role: AdminRole;
  branchId?: number | null;
  isActive?: boolean;
}

export interface UpdateAdminUserDTO {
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

export interface CreateBranchDTO {
  code: string;
  name: string;
  type?: BranchType;
  city?: string;
  state?: string;
  address?: string;
  isActive?: boolean;
}

export interface UpdateBranchDTO {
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
  pinHash: string;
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

export interface EmployeePublic {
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

export interface CreateEmployeeDTO {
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
  email?: string;
  phone?: string;
  address?: string;
  avatarUrl?: string;
  hourlyRate?: number;
  overtimeRate?: number;
  hireDate?: string;
  emergencyContact?: string;
}

export interface UpdateEmployeeDTO {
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
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  hourlyRate?: number | null;
  overtimeRate?: number | null;
  hireDate?: string | null;
  emergencyContact?: string | null;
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
  branchId?: number | null;
  branchCode?: string | null;
  branchName?: string | null;
  workArea?: string | null;
  notes?: string;
}

export interface CreatePunchDTO {
  badgeNumber: string;
  pin: string;
  punchType?: PunchType;
  deviceId?: string;
  branchId?: number;
  workArea?: string;
  notes?: string;
  language?: 'en' | 'es' | 'fr';
}

export interface UpdatePunchDTO {
  employeeId?: number;
  badgeNumber?: string;
  punchType?: PunchType;
  punchedAt?: string;
  rawPunchedAt?: string;
  branchId?: number | null;
  workArea?: string | null;
  notes?: string;
}

export type ShiftStatus = 'IN_PROGRESS' | 'LATE' | 'COMPLETED' | 'OFF' | 'VACATION';

export interface UpdateShiftDTO {
  employeeId: number;
  date: string;
  clockInTime?: string;
  clockOutTime?: string;
  status?: ShiftStatus;
  branchId?: number | null;
  workArea?: string | null;
  notes?: string;
}

export interface ChangePinDTO {
  badgeNumber: string;
  currentPin: string;
  newPin: string;
}

export interface PunchQueryResult {
  punches: Punch[];
  totalCount: number;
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

export interface PunchRoundingConfig {
  enablePunchRounding: boolean;
  shiftStartTime: string;
  signInEarlyGraceMinutes: number;
  signInLateGraceMinutes: number;
  shiftEndTime: string;
  signOutEarlyGraceMinutes: number;
  signOutLateGraceMinutes: number;
  saturdayShiftStartTime?: string;
  saturdayShiftEndTime?: string;
}

export interface SystemSettings {
  companyName: string;
  punchSuccessTimeoutSeconds: number;
  adminPinHash: string;
  allowSelfPinChange: boolean;
  duplicatePunchThresholdSeconds: number;
  requireDeviceAuthorization: boolean;
  lockDeviceRegistration: boolean;
  operatingMode?: 'kiosk' | 'admin';
  kioskPairingCode: string;
  enablePunchRounding: boolean;
  shiftStartTime: string;
  signInEarlyGraceMinutes: number;
  signInLateGraceMinutes: number;
  shiftEndTime: string;
  signOutEarlyGraceMinutes: number;
  signOutLateGraceMinutes: number;
  saturdayShiftStartTime: string;
  saturdayShiftEndTime: string;
  csvHourRounder: boolean;
  lastNameOrder: boolean;
  punchSound: boolean;
}
