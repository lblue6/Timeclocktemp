import React, { useEffect, useState, useCallback } from 'react';
import { Menu, Sun, Moon } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { MobileApi } from './services/api';
import { MobileDashboardData, MobileView } from './types';
import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './components/LoginScreen';
import { NavigationDrawer } from './components/NavigationDrawer';
import { DashboardView } from './components/DashboardView';
import { TimesheetsView } from './components/TimesheetsView';
import { PayHistoryView, PayHistorySection } from './components/PayHistoryView';
import { ProfileView } from './components/ProfileView';
import { ChangePinView } from './components/ChangePinView';

// Minimum display duration (in milliseconds) for the branded launch splash screen
const SPLASH_MIN_DURATION_MS = 3000;

const MobileAppShell: React.FC = () => {
  const { employee, isAuthenticated, isInitializing, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeView, setActiveView] = useState<MobileView>('dashboard');
  const [paySection, setPaySection] = useState<PayHistorySection>('ytd');
  const [dashboardData, setDashboardData] = useState<MobileDashboardData | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  // Enforce a minimum 3-second splash screen display on launch
  useEffect(() => {
    const timer = setTimeout(() => {
      setSplashMinElapsed(true);
    }, SPLASH_MIN_DURATION_MS);
    return () => clearTimeout(timer);
  }, []);

  // Keep splash visible until both the 3-second timer and silent auth initialization complete
  const showSplash = !splashMinElapsed || isInitializing;

  const fetchDashboard = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingDashboard(true);
    try {
      const data = await MobileApi.getDashboard();
      setDashboardData(data);
    } finally {
      setLoadingDashboard(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      void fetchDashboard();
    } else {
      setDashboardData(null);
      setActiveView('dashboard');
    }
  }, [isAuthenticated, fetchDashboard]);

  // Subscribe to employee-scoped SSE stream for live kiosk punch updates
  useEffect(() => {
    if (!isAuthenticated) return;
    const stream = MobileApi.createEventStream();
    if (!stream) return;

    const handleRefresh = () => {
      void fetchDashboard();
    };

    stream.addEventListener('PUNCH_CREATED', handleRefresh);
    stream.addEventListener('PUNCH_UPDATED', handleRefresh);
    stream.addEventListener('SHIFT_UPDATED', handleRefresh);
    stream.addEventListener('SETTINGS_UPDATED', handleRefresh);

    return () => {
      stream.close();
    };
  }, [isAuthenticated, fetchDashboard]);

  // Prefer the backend-resolved client company, falling back to employee's department or default
  const companyName =
    dashboardData?.companyName ||
    (employee?.department && !['General', 'Temporary Staff'].includes(employee.department)
      ? employee.department
      : 'FDS Packaging');

  const initials = employee
    ? `${employee.firstName[0] || ''}${employee.lastName[0] || ''}`.toUpperCase()
    : 'SS';

  return (
    <>
      <SplashScreen visible={showSplash} />

      {!isAuthenticated ? (
        <LoginScreen />
      ) : (
        <div className="min-h-[100dvh] flex flex-col bg-[#F4F5F7] dark:bg-[#101316] text-gray-900 dark:text-white transition-colors duration-200">
          {/* Sticky Mobile Header with Theme Toggle (#1) & Branded Avatar */}
          <header className="sticky top-0 z-30 bg-white dark:bg-[#1D2124] border-b border-gray-200 dark:border-[#2E343B] pt-safe transition-colors">
            <div className="h-14 px-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="p-1.5 -ml-1.5 rounded-lg text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-[#24292E] active:scale-95 transition"
                >
                  <Menu className="w-6 h-6" />
                </button>
                <span className="text-[15px] font-semibold text-gray-900 dark:text-white truncate">
                  Surestaff - {companyName}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Light / Dark Theme Toggle (matching Admin Portal Sun/Moon icons) */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition active:scale-95 ${
                    isDark
                      ? 'text-amber-400 bg-[#24292E] border-[#2E343B] hover:border-[#E90152]/60'
                      : 'text-neutral-700 bg-white border-neutral-300 hover:text-[#B50141] hover:border-[#B50141]/40'
                  }`}
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {/* Employee Profile Avatar (Photo or Initials) */}
                <button
                  type="button"
                  onClick={() => setActiveView('profile')}
                  aria-label="Open profile"
                  className="w-8 h-8 rounded-full bg-black text-white text-xs font-bold flex items-center justify-center border-[1.5px] border-[#B50141] dark:border-[#E90152] active:scale-95 transition overflow-hidden"
                >
                  {employee?.avatarUrl ? (
                    <img
                      src={employee.avatarUrl}
                      alt={`${employee.firstName} ${employee.lastName}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Slide-Out Navigation Drawer */}
          <NavigationDrawer
            isOpen={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            activeView={activeView}
            onNavigate={(view, section) => {
              setActiveView(view);
              if (view === 'pay-history') {
                setPaySection(section === 'stubs' ? 'stubs' : 'ytd');
              }
            }}
            onLogout={() => void logout()}
            companyName={companyName}
            badgeNumber={employee?.badgeNumber || ''}
          />

          {/* Active Screen Content */}
          <main className="flex-1 pb-safe">
            {activeView === 'dashboard' && (
              <DashboardView
                data={dashboardData}
                loading={loadingDashboard}
                onRefresh={() => void fetchDashboard()}
                onNavigate={(view) => {
                  setActiveView(view);
                  if (view === 'pay-history') {
                    setPaySection('ytd');
                  }
                }}
              />
            )}
            {activeView === 'timesheets' && <TimesheetsView />}
            {activeView === 'pay-history' && (
              <PayHistoryView
                section={paySection}
                clientCompany={companyName}
                onSectionChange={setPaySection}
              />
            )}
            {activeView === 'profile' && <ProfileView />}
            {activeView === 'security' && <ChangePinView />}
          </main>
        </div>
      )}
    </>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <MobileAppShell />
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
