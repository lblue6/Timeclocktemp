import {
  AdminSession,
  AdminUserPublic,
  CreateAdminUserInput,
  UpdateAdminUserInput,
  Branch,
  CreateBranchInput,
  UpdateBranchInput,
  Employee,
  CreateEmployeeInput,
  UpdateEmployeeInput,
  Punch,
  UpdatePunchInput,
  TimecardShift,
  UpdateTimecardShiftInput,
  TimecardReportResult,
  AuthorizedDevice,
  SystemSettings,
  PunchType,
  DeviceRole,
} from '../types';

const API_BASE_URL = '/api';

/**
 * Generic fetch wrapper with clean error handling, cache prevention, and JSON parsing.
 */
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const storedDeviceId = localStorage.getItem('timeclock_device_id') || '';

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    'x-device-id': storedDeviceId,
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Request failed with status ${response.status}`);
  }

  // Trigger instant cross-tab notification after any state-mutating request
  if (options.method && options.method !== 'GET') {
    try {
      const channel = new BroadcastChannel('timeclock_sync');
      channel.postMessage({ type: 'MUTATION_SYNC', endpoint, timestamp: Date.now() });
      channel.close();
    } catch {
      // Ignore if BroadcastChannel is unsupported in environment
    }
  }

  return data;
}

export const api = {
  // =========================================================================
  // Punch & Kiosk Endpoints
  // =========================================================================
  createPunch: async (badgeNumber: string, pin: string, punchType?: PunchType, notes?: string, language?: string) => {
    return request<{
      success: boolean;
      data: Punch;
      employeeName: string;
      formattedTime: string;
      punchType: PunchType;
      shiftDuration?: string;
      message: string;
    }>('/punches', {
      method: 'POST',
      body: JSON.stringify({ badgeNumber, pin, punchType, notes, language }),
    });
  },

  changePin: async (badgeNumber: string, currentPin: string, newPin: string, verifyPin: string) => {
    return request<{ success: boolean; message: string }>('/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ badgeNumber, currentPin, newPin, verifyPin }),
    });
  },

  // =========================================================================
  // Device Security & Pairing Endpoints
  // =========================================================================
  verifyDevice: async (deviceId?: string) => {
    return request<{
      success: boolean;
      data: {
        isAuthorized: boolean;
        device: AuthorizedDevice | null;
        requireAuth: boolean;
        isRegistrationLocked: boolean;
      };
    }>('/devices/verify', {
      method: 'POST',
      body: JSON.stringify({ deviceId: deviceId || localStorage.getItem('timeclock_device_id') || '' }),
    });
  },

  registerDevice: async (pairingCode: string, deviceName: string, deviceRole: DeviceRole = 'KIOSK') => {
    return request<{
      success: boolean;
      data: { deviceId: string; device: AuthorizedDevice };
      message: string;
    }>('/devices/register', {
      method: 'POST',
      body: JSON.stringify({ pairingCode, deviceName, deviceRole }),
    });
  },

  getAuthorizedDevices: async () => {
    return request<{
      success: boolean;
      data: {
        devices: AuthorizedDevice[];
        isAuthRequired: boolean;
        isRegistrationLocked: boolean;
        pairingCode: string;
      };
    }>('/devices');
  },

  revokeDevice: async (id: number) => {
    return request<{ success: boolean; message: string }>(`/devices/${id}`, {
      method: 'DELETE',
    });
  },

  assignDeviceBranch: async (id: number, branchId: number | null) => {
    return request<{ success: boolean; data: AuthorizedDevice; message: string }>(`/devices/${id}/branch`, {
      method: 'PUT',
      body: JSON.stringify({ branchId }),
    });
  },

  // =========================================================================
  // Corporate Branches & Onsite Locations (CRUD)
  // =========================================================================
  getBranches: async (activeOnly?: boolean) => {
    const queryString = activeOnly ? '?activeOnly=true' : '';
    return request<{ success: boolean; data: Branch[] }>(`/branches${queryString}`);
  },

  createBranch: async (branch: CreateBranchInput) => {
    return request<{ success: boolean; data: Branch; message: string }>('/branches', {
      method: 'POST',
      body: JSON.stringify(branch),
    });
  },

  updateBranch: async (id: number, branch: UpdateBranchInput) => {
    return request<{ success: boolean; data: Branch; message: string }>(`/branches/${id}`, {
      method: 'PUT',
      body: JSON.stringify(branch),
    });
  },

  deleteBranch: async (id: number) => {
    return request<{ success: boolean; message: string }>(`/branches/${id}`, {
      method: 'DELETE',
    });
  },

  updateDeviceSettings: async (
    requireDeviceAuthorization: boolean,
    pairingCode?: string,
    lockDeviceRegistration?: boolean
  ) => {
    return request<{ success: boolean; message: string }>('/devices/settings', {
      method: 'PUT',
      body: JSON.stringify({ requireDeviceAuthorization, pairingCode, lockDeviceRegistration }),
    });
  },

  // =========================================================================
  // Employee Management (CRUD)
  // =========================================================================
  getEmployees: async (search?: string, activeOnly?: boolean, branchId?: number) => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (activeOnly) params.append('activeOnly', 'true');
    if (branchId) params.append('branchId', String(branchId));
    const queryString = params.toString() ? `?${params.toString()}` : '';

    return request<{ success: boolean; data: Employee[] }>(`/employees${queryString}`);
  },

  getEmployee: async (id: number) => {
    return request<{ success: boolean; data: Employee }>(`/employees/${id}`);
  },

  createEmployee: async (employee: CreateEmployeeInput) => {
    return request<{ success: boolean; data: Employee; message: string }>('/employees', {
      method: 'POST',
      body: JSON.stringify(employee),
    });
  },

  updateEmployee: async (id: number, employee: UpdateEmployeeInput) => {
    return request<{ success: boolean; data: Employee; message: string }>(`/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(employee),
    });
  },

  deleteEmployee: async (id: number) => {
    return request<{ success: boolean; message: string }>(`/employees/${id}`, {
      method: 'DELETE',
    });
  },

  resetEmployeePin: async (id: number, newPin: string) => {
    return request<{ success: boolean; message: string }>(`/employees/${id}/reset-pin`, {
      method: 'POST',
      body: JSON.stringify({ newPin }),
    });
  },

  // =========================================================================
  // Timecards & Worked Hours (Payroll)
  // =========================================================================
  getTimecards: async (filters: {
    employeeId?: number;
    branchId?: number;
    workArea?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters.employeeId) params.append('employeeId', String(filters.employeeId));
    if (filters.branchId) params.append('branchId', String(filters.branchId));
    if (filters.workArea) params.append('workArea', filters.workArea);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';

    return request<{ success: boolean; data: TimecardReportResult }>(`/timecards${queryString}`);
  },

  updateTimecardShift: async (shiftData: UpdateTimecardShiftInput) => {
    return request<{ success: boolean; data: TimecardShift; message: string }>('/timecards/shift', {
      method: 'PUT',
      body: JSON.stringify(shiftData),
    });
  },

  getExportTimecardsCsvUrl: (
    startDate?: string,
    endDate?: string,
    employeeId?: string | number,
    branchId?: string | number,
    workArea?: string
  ) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (employeeId) params.append('employeeId', String(employeeId));
    if (branchId) params.append('branchId', String(branchId));
    if (workArea) params.append('workArea', workArea);
    return `/api/timecards/export?${params.toString()}`;
  },

  // =========================================================================
  // Punch Logs & Reports
  // =========================================================================
  getPunches: async (filters: { employeeId?: number; badgeNumber?: string; startDate?: string; endDate?: string }) => {
    const params = new URLSearchParams();
    if (filters.employeeId) params.append('employeeId', String(filters.employeeId));
    if (filters.badgeNumber) params.append('badgeNumber', filters.badgeNumber);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';

    return request<{ success: boolean; data: { punches: Punch[]; totalCount: number } }>(`/punches${queryString}`);
  },

  updatePunch: async (id: number, punchData: UpdatePunchInput) => {
    return request<{ success: boolean; data: Punch; message: string }>(`/punches/${id}`, {
      method: 'PUT',
      body: JSON.stringify(punchData),
    });
  },

  deletePunch: async (id: number) => {
    return request<{ success: boolean; message: string }>(`/punches/${id}`, {
      method: 'DELETE',
    });
  },

  getExportCsvUrl: (startDate?: string, endDate?: string, employeeId?: string | number) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (employeeId) params.append('employeeId', String(employeeId));
    return `/api/punches/export?${params.toString()}`;
  },

  resetPunchHistory: async () => {
    return request<{ success: boolean; message: string; data: { deletedCount: number; resetAt: string } }>(
      '/punches/reset',
      {
        method: 'POST',
      }
    );
  },

  // =========================================================================
  // Auth, RBAC Admin Users & Settings
  // =========================================================================
  verifyAdmin: async (pin: string, username?: string) => {
    return request<{ success: boolean; message: string; data?: { session: AdminSession } }>('/auth/verify-admin', {
      method: 'POST',
      body: JSON.stringify({ pin, username: username?.trim() || undefined }),
    });
  },

  getAdminUsers: async () => {
    return request<{ success: boolean; data: AdminUserPublic[] }>('/admin-users');
  },

  createAdminUser: async (payload: CreateAdminUserInput) => {
    return request<{ success: boolean; data: AdminUserPublic; message: string }>('/admin-users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUser: async (id: number, payload: UpdateAdminUserInput) => {
    return request<{ success: boolean; data: AdminUserPublic; message: string }>(`/admin-users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteAdminUser: async (id: number) => {
    return request<{ success: boolean; message: string }>(`/admin-users/${id}`, {
      method: 'DELETE',
    });
  },

  updateAdminPin: async (currentPin: string, newPin: string) => {
    return request<{ success: boolean; message: string }>('/auth/update-admin-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    });
  },

  getSettings: async () => {
    return request<{ success: boolean; data: SystemSettings }>('/settings');
  },

  updateSettings: async (settings: Partial<SystemSettings>) => {
    return request<{ success: boolean; data: SystemSettings; message: string }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },
};
