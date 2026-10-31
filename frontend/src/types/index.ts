export interface Employee {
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

export interface CreateEmployeeInput {
  badgeNumber: string;
  pin: string;
  firstName: string;
  lastName: string;
  department?: string;
  role?: string;
  isActive?: boolean;
}

export interface UpdateEmployeeInput {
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
