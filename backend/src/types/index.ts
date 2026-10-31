/**
 * Data models and DTOs for the Employee Time Clock & Management System.
 * Adheres to strict typing and Clean Architecture principles.
 */

export interface Employee {
  id: number;
  badgeNumber: string;
  pinHash: string;
  firstName: string;
  lastName: string;
  department: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeePublic {
  id: number;
  badgeNumber: string;
  firstName: string;
  lastName: string;
  department: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeDTO {
  badgeNumber: string;
  pin: string;
  firstName: string;
  lastName: string;
  department?: string;
  role?: string;
  isActive?: boolean;
}

export interface UpdateEmployeeDTO {
  badgeNumber?: string;
  pin?: string;
  firstName?: string;
  lastName?: string;
  department?: string;
  role?: string;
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

export interface CreatePunchDTO {
  badgeNumber: string;
  pin: string;
  punchType?: PunchType;
  notes?: string;
  language?: 'en' | 'es' | 'fr';
}

export interface UpdatePunchDTO {
  employeeId?: number;
  badgeNumber?: string;
  punchType?: PunchType;
  punchedAt?: string;
  rawPunchedAt?: string;
  notes?: string;
}

export type ShiftStatus = 'IN_PROGRESS' | 'LATE' | 'COMPLETED' | 'OFF' | 'VACATION';

export interface UpdateShiftDTO {
  employeeId: number;
  date: string;
  clockInTime?: string;
  clockOutTime?: string;
  status?: ShiftStatus;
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
  ipAddress?: string;
  userAgent?: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface PunchRoundingConfig {
  enablePunchRounding: boolean;
  shiftStartTime: string; // e.g. "06:00" (Mon-Fri)
  signInEarlyGraceMinutes: number; // e.g. 10
  signInLateGraceMinutes: number; // e.g. 5
  shiftEndTime: string; // e.g. "16:30" (Mon-Fri)
  signOutEarlyGraceMinutes: number; // e.g. 5
  signOutLateGraceMinutes: number; // e.g. 10
  saturdayShiftStartTime?: string; // e.g. "05:00" (Saturday)
  saturdayShiftEndTime?: string; // e.g. "12:00" (Saturday)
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
  // Punch Time Rounding & Grace Windows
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
