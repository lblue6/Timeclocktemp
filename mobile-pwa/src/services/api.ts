import {
  AuthSessionResponse,
  EmployeePublic,
  MobileDashboardData,
  MobilePayHistoryResponse,
  MobileProfileResponse,
  MobileTimesheetData,
  SupportedLanguage,
} from '../types';

const API_BASE = '/api/v1/mobile';
const REFRESH_STORAGE_KEY = 'surestaff_mobile_rt';

/**
 * In-memory access token storage (never written to localStorage to minimize XSS exposure).
 * Refresh tokens use HttpOnly cookies in production and optional fallback storage for LAN/PWA dev.
 */
let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setStoredRefreshToken(token: string | null, persist: boolean = true): void {
  if (!token) {
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    sessionStorage.removeItem(REFRESH_STORAGE_KEY);
    return;
  }
  if (persist) {
    localStorage.setItem(REFRESH_STORAGE_KEY, token);
    sessionStorage.removeItem(REFRESH_STORAGE_KEY);
  } else {
    sessionStorage.setItem(REFRESH_STORAGE_KEY, token);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
  }
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_STORAGE_KEY) || sessionStorage.getItem(REFRESH_STORAGE_KEY);
}

/**
 * Silently rotates the refresh token and returns a new access token.
 * Coalesces concurrent 401 refreshes into a single network request.
 */
export async function refreshAccessToken(): Promise<AuthSessionResponse | null> {
  if (refreshPromise) {
    const token = await refreshPromise;
    return token ? ({ accessToken: token } as AuthSessionResponse) : null;
  }

  let sessionResult: AuthSessionResponse | null = null;

  refreshPromise = (async () => {
    try {
      const storedRt = getStoredRefreshToken();
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedRt ? { refreshToken: storedRt } : {}),
      });

      if (!res.ok) {
        setAccessToken(null);
        setStoredRefreshToken(null);
        return null;
      }

      const json = await res.json();
      const data = json.data as AuthSessionResponse;
      setAccessToken(data.accessToken);
      const wasPersistent = Boolean(localStorage.getItem(REFRESH_STORAGE_KEY));
      setStoredRefreshToken(data.refreshToken, wasPersistent);
      sessionResult = data;
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  await refreshPromise;
  return sessionResult;
}

/**
 * Authenticated fetch wrapper with automatic 401 token refresh & retry.
 */
async function apiFetch<T>(path: string, options: RequestInit = {}, retryOn401: boolean = true): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && retryOn401) {
    const refreshed = await refreshAccessToken();
    if (refreshed?.accessToken) {
      return apiFetch<T>(path, options, false);
    }
  }

  const json = await response.json().catch(() => ({ success: false, message: 'Unexpected server response.' }));
  if (!response.ok || json.success === false) {
    throw new Error(json.message || `Request failed with status ${response.status}`);
  }

  return json.data as T;
}

/**
 * Mobile PWA API Client connecting to /api/v1/mobile/*
 */
export const MobileApi = {
  async login(
    badgeNumber: string,
    pin: string,
    language: SupportedLanguage,
    keepSignedIn: boolean
  ): Promise<AuthSessionResponse> {
    const data = await apiFetch<AuthSessionResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ badgeNumber, pin, language }),
      },
      false
    );
    setAccessToken(data.accessToken);
    setStoredRefreshToken(data.refreshToken, keepSignedIn);
    return data;
  },

  async logout(): Promise<void> {
    const storedRt = getStoredRefreshToken();
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storedRt ? { refreshToken: storedRt } : {}),
      });
    } finally {
      setAccessToken(null);
      setStoredRefreshToken(null);
    }
  },

  getDashboard(): Promise<MobileDashboardData> {
    return apiFetch<MobileDashboardData>('/dashboard');
  },

  getTimesheets(params?: { week?: string; startDate?: string; endDate?: string }): Promise<MobileTimesheetData> {
    const query = new URLSearchParams();
    if (params?.week) query.set('week', params.week);
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const qs = query.toString();
    return apiFetch<MobileTimesheetData>(`/timesheets${qs ? `?${qs}` : ''}`);
  },

  getPayHistory(): Promise<MobilePayHistoryResponse> {
    return apiFetch<MobilePayHistoryResponse>('/pay-history');
  },

  getProfile(): Promise<MobileProfileResponse> {
    return apiFetch<MobileProfileResponse>('/profile');
  },

  updateProfile(payload: {
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    avatarUrl?: string | null;
    emergencyContact?: string | null;
  }): Promise<EmployeePublic> {
    return apiFetch<EmployeePublic>('/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async changePin(currentPin: string, newPin: string, verifyPin: string): Promise<string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (inMemoryAccessToken) headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    const res = await fetch(`${API_BASE}/profile/pin`, {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify({ currentPin, newPin, verifyPin }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Unable to change PIN.');
    }
    return json.message as string;
  },

  /**
   * Opens an authenticated employee-scoped Server-Sent Events stream.
   */
  createEventStream(): EventSource | null {
    const token = getAccessToken();
    if (!token) return null;
    return new EventSource(`${API_BASE}/events?token=${encodeURIComponent(token)}`);
  },
};
