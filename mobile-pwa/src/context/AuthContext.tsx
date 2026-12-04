import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { EmployeePublic, SupportedLanguage } from '../types';
import { MobileApi, refreshAccessToken, getStoredRefreshToken } from '../services/api';

interface AuthContextValue {
  employee: EmployeePublic | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  login: (badgeNumber: string, pin: string, language: SupportedLanguage, keepSignedIn: boolean) => Promise<void>;
  logout: () => Promise<void>;
  setEmployee: React.Dispatch<React.SetStateAction<EmployeePublic | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Manages authenticated employee session lifecycle, silent startup refresh, and sign-out.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [employee, setEmployee] = useState<EmployeePublic | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        if (getStoredRefreshToken()) {
          const session = await refreshAccessToken();
          if (active && session?.employee) {
            setEmployee(session.employee);
          }
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    };
    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (badgeNumber: string, pin: string, language: SupportedLanguage, keepSignedIn: boolean) => {
      const session = await MobileApi.login(badgeNumber, pin, language, keepSignedIn);
      setEmployee(session.employee);
    },
    []
  );

  const logout = useCallback(async () => {
    await MobileApi.logout();
    setEmployee(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        employee,
        isAuthenticated: Boolean(employee),
        isInitializing,
        login,
        logout,
        setEmployee,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
