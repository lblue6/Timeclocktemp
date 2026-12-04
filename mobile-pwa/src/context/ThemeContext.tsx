import React, { createContext, useContext, useEffect, useState } from 'react';

export type MobileTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: MobileTheme;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (next: MobileTheme) => void;
}

const THEME_STORAGE_KEY = 'surestaff_mobile_theme';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * Manages Light/Dark mode across the SureStaff Mobile PWA.
 * Persists user preference in localStorage and syncs the root `dark` class + PWA theme-color meta tag.
 */
export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<MobileTheme>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  });

  const isDark = theme === 'dark';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#101316' : '#000000');
    }
  }, [isDark]);

  const setTheme = (next: MobileTheme) => {
    localStorage.setItem(THEME_STORAGE_KEY, next);
    setThemeState(next);
  };

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
