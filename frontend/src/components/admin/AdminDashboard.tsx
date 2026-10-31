import React, { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useLanguage } from '../../context/LanguageContext';
import { Employee, Punch, TimecardShift, AuthorizedDevice, SystemSettings } from '../../types';
import { api } from '../../services/api';
import { EmployeeTable } from './EmployeeTable';
import { EmployeeModal } from './EmployeeModal';
import { TimecardsTable } from './TimecardsTable';
import { PunchHistoryTable } from './PunchHistoryTable';
import { PunctualityAnalytics } from './PunctualityAnalytics';
import { AuthorizedDevicesTable } from './AuthorizedDevicesTable';
import { SettingsModal } from './SettingsModal';
import {
  Users,
  Clock,
  Settings,
  ArrowLeft,
  UserCheck,
  KeyRound,
  CalendarDays,
  BarChart3,
  Tablet,
  Sun,
  Moon,
  Loader2,
} from 'lucide-react';

interface AdminDashboardProps {
  onBackToKiosk: () => void;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onSettingsUpdated?: (settings: SystemSettings) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBackToKiosk,
  onShowToast,
  onSettingsUpdated,
}) => {
  const { t } = useLanguage();

  // Admin Portal Theme (Light / Dark)
  const [adminTheme, setAdminTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('admin_portal_theme') as 'light' | 'dark') || 'light';
  });

  const isDark = adminTheme === 'dark';

  // Keep root <html> element's 'dark' class in sync so all Tailwind dark: classes match isDark
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isDark]);

  /**
   * Switches between Light and Dark theme atomically in a single paint frame
   * while temporarily disabling CSS transitions to prevent any color flicker.
   */
  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    const root = document.documentElement;

    root.classList.add('theme-switching');

    flushSync(() => {
      root.classList.toggle('dark', next === 'dark');
      setAdminTheme(next);
    });
    localStorage.setItem('admin_portal_theme', next);

    // Force synchronous style/layout reflow before re-enabling hover transitions
    void root.offsetHeight;

    requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
  };

  // Active Navigation Tab: 'timecards' | 'employees' | 'punches' | 'analytics' | 'devices'
  const [activeTab, setActiveTab] = useState<'timecards' | 'employees' | 'punches' | 'analytics' | 'devices'>('timecards');

  // Data States
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [punches, setPunches] = useState<Punch[]>([]);
  const [timecards, setTimecards] = useState<TimecardShift[]>([]);
  const [totalHours, setTotalHours] = useState<number>(0);
  const [completedShiftsCount, setCompletedShiftsCount] = useState<number>(0);
  const [inProgressCount, setInProgressCount] = useState<number>(0);

  const [devices, setDevices] = useState<AuthorizedDevice[]>([]);
  const [isAuthRequired, setIsAuthRequired] = useState(false);
  const [isRegistrationLocked, setIsRegistrationLocked] = useState(false);
  const [pairingCode, setPairingCode] = useState('SURESTAFF-2026');

  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Modal States
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [resetPinEmployee, setResetPinEmployee] = useState<Employee | null>(null);
  const [newResetPin, setNewResetPin] = useState('');
  const [isResettingPin, setIsResettingPin] = useState(false);

  // Load all dashboard data with optional silent background refresh
  const loadData = async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const [empRes, punchRes, timecardRes, deviceRes, setRes] = await Promise.all([
        api.getEmployees(searchQuery),
        api.getPunches({}),
        api.getTimecards({}),
        api.getAuthorizedDevices(),
        api.getSettings(),
      ]);

      setEmployees(empRes.data || []);
      setPunches(punchRes.data?.punches || []);
      setTimecards(timecardRes.data?.shifts || []);
      setTotalHours(timecardRes.data?.totalHours || 0);
      setCompletedShiftsCount(timecardRes.data?.completedShiftsCount || 0);
      setInProgressCount(timecardRes.data?.inProgressCount || 0);

      setDevices(deviceRes.data?.devices || []);
      setIsAuthRequired(Boolean(deviceRes.data?.isAuthRequired));
      setIsRegistrationLocked(Boolean(deviceRes.data?.isRegistrationLocked));
      setPairingCode(deviceRes.data?.pairingCode || 'SURESTAFF-2026');

      setSettings(setRes.data || null);
    } catch (error: any) {
      if (!silent) {
        onShowToast(error.message || 'Failed to load dashboard data.', 'error');
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  };

  // Initial load and live real-time auto-synchronization
  useEffect(() => {
    // Initial fetch
    loadData();

    // 1. Cross-tab instant local sync
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('timeclock_sync');
      channel.onmessage = () => {
        loadData(true);
      };
    } catch (err) {
      // Ignore if unsupported in environment
    }

    // 2. Real-time Server-Sent Events (SSE) stream listener
    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource('/api/events');

      const handleLiveEvent = () => {
        loadData(true);
      };

      eventSource.addEventListener('CONNECTED', handleLiveEvent);
      eventSource.addEventListener('PUNCH_CREATED', handleLiveEvent);
      eventSource.addEventListener('PUNCH_UPDATED', handleLiveEvent);
      eventSource.addEventListener('SHIFT_UPDATED', handleLiveEvent);
      eventSource.addEventListener('PUNCH_DELETED', handleLiveEvent);
      eventSource.addEventListener('PUNCH_RESET', handleLiveEvent);
      eventSource.addEventListener('EMPLOYEE_UPDATED', handleLiveEvent);
      eventSource.addEventListener('SETTINGS_UPDATED', handleLiveEvent);

      eventSource.onerror = () => {
        // EventSource will automatically attempt reconnection
      };
    } catch (err) {
      console.warn('SSE stream connection warning:', err);
    }

    // 3. Refresh immediately when browser tab regains focus or wakes up
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadData(true);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    // 4. Fallback interval polling every 20 seconds
    const fallbackPoll = setInterval(() => {
      loadData(true);
    }, 20000);

    return () => {
      channel?.close();
      eventSource?.close();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(fallbackPoll);
    };
  }, [searchQuery]);

  // Employee Actions
  const handleAddEmployee = () => {
    setSelectedEmployee(null);
    setIsEmployeeModalOpen(true);
  };

  const handleEditEmployee = (emp: Employee) => {
    setSelectedEmployee(emp);
    setIsEmployeeModalOpen(true);
  };

  const handleDeleteEmployee = async (id: number) => {
    if (!window.confirm(t('delete_confirm'))) return;

    try {
      await api.deleteEmployee(id);
      onShowToast('Employee deleted successfully.', 'success');
      loadData();
    } catch (error: any) {
      onShowToast(error.message || 'Failed to delete employee.', 'error');
    }
  };

  const handleResetPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPinEmployee || !newResetPin.trim() || newResetPin.trim().length < 4) {
      onShowToast(t('pin_min_length'), 'error');
      return;
    }

    setIsResettingPin(true);
    try {
      await api.resetEmployeePin(resetPinEmployee.id, newResetPin.trim());
      onShowToast(`PIN for ${resetPinEmployee.firstName} reset successfully.`, 'success');
      setResetPinEmployee(null);
      setNewResetPin('');
    } catch (error: any) {
      onShowToast(error.message || 'Failed to reset PIN.', 'error');
    } finally {
      setIsResettingPin(false);
    }
  };

  const handleDeletePunch = async (id: number) => {
    if (!window.confirm(t('delete_punch_confirm'))) return;

    try {
      await api.deletePunch(id);
      onShowToast('Punch record deleted.', 'success');
      loadData();
    } catch (error: any) {
      onShowToast(error.message || 'Failed to delete punch.', 'error');
    }
  };

  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((e) => e.isActive).length;

  return (
    <div className={`min-h-screen flex flex-col overflow-x-hidden ${isDark ? 'dark bg-slate-900 text-slate-100' : 'bg-[#F1F5F9] text-slate-900'}`}>
      {/* Top Navbar */}
      <header
        className={`border-b sticky top-0 z-30 shadow-xs ${
          isDark
            ? 'bg-[#0B192C] border-slate-800'
            : 'bg-white border-slate-200/90'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left Section: Back to Terminal Button + Fixed App Branding ("Time Clock Temp") */}
          <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
            {settings?.operatingMode !== 'admin' && (
              <>
                <button
                  onClick={onBackToKiosk}
                  className={`flex items-center space-x-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors border shrink-0 ${
                    isDark
                      ? 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-slate-50 hover:bg-sky-50 text-slate-700 hover:text-sky-700 border-slate-300 shadow-2xs'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('back_to_terminal')}</span>
                </button>
                <div className={`h-7 w-px shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
              </>
            )}

            {/* Official App Icon & Fixed Application Title */}
            <div className="flex items-center space-x-2.5 min-w-0">
              <img
                src="/assets/timeclock-icon.png"
                alt="Time Clock Temp Icon"
                width={44}
                height={44}
                className="w-9 h-9 sm:w-11 sm:h-11 object-contain select-none shrink-0"
              />
              <span
                className={`text-lg sm:text-2xl font-extrabold tracking-tight truncate ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                Time Clock Temp
              </span>
            </div>
          </div>

          {/* Right Section: Dynamic Company Name | Admin Portal + Theme Switcher & Settings */}
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            <div className="hidden md:flex items-center mr-2 lg:mr-4">
              <h1
                className={`text-sm lg:text-base font-bold tracking-tight ${
                  isDark ? 'text-white' : 'text-slate-900'
                }`}
              >
                {settings?.companyName || t('company_name')}{' '}
                <span
                  className={
                    isDark
                      ? 'text-slate-400 font-normal text-xs lg:text-sm'
                      : 'text-slate-500 font-medium text-xs lg:text-sm'
                  }
                >
                  | {t('admin_portal')}
                </span>
              </h1>
            </div>

            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg transition-colors flex items-center space-x-1.5 text-xs font-semibold border ${
                isDark
                  ? 'text-amber-400 bg-slate-800/60 hover:bg-slate-700 border-slate-700'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-slate-300 bg-white shadow-2xs'
              }`}
              title={isDark ? t('switch_to_light') : t('switch_to_dark')}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => setIsSettingsModalOpen(true)}
              className={`px-3 py-2 rounded-lg transition-colors flex items-center space-x-1.5 text-xs font-semibold border ${
                isDark
                  ? 'text-slate-200 bg-slate-800/60 hover:bg-slate-700 border-slate-700'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-slate-300 bg-white shadow-2xs'
              }`}
              title="System Settings"
            >
              <Settings className="w-4 h-4" />
              <span className="hidden sm:inline">{t('settings')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {/* Total Worked Hours */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('total_worked_hours')}
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
                {totalHours.toFixed(1)}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('hrs')}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-sky-100/80 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center border border-sky-200/60 dark:border-transparent">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          {/* Active Employees */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('active_staff')}
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {activeEmployees}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>/ {totalEmployees}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/60 dark:border-transparent">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          {/* Total Employees */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('workforce_roster')}
              </p>
              <h3 className={`text-2xl sm:text-3xl font-extrabold mt-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {totalEmployees}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('employees_label')}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center border border-slate-200/80 dark:border-transparent">
              <Users className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className={`border-b ${isDark ? 'border-slate-700' : 'border-slate-300'}`}>
          <nav className="flex space-x-6 sm:space-x-8 overflow-x-auto" aria-label="Tabs">
            <button
              onClick={() => setActiveTab('timecards')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'timecards'
                  ? 'border-sky-600 text-sky-600 dark:border-sky-400 dark:text-sky-400'
                  : isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-400 font-semibold'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>{t('timecards_tab')}</span>
            </button>

            <button
              onClick={() => setActiveTab('employees')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'employees'
                  ? 'border-sky-600 text-sky-600 dark:border-sky-400 dark:text-sky-400'
                  : isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-400 font-semibold'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{t('employees_tab')} ({employees.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('punches')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'punches'
                  ? 'border-sky-600 text-sky-600 dark:border-sky-400 dark:text-sky-400'
                  : isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-400 font-semibold'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{t('punch_history_tab')} ({punches.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'analytics'
                  ? 'border-sky-600 text-sky-600 dark:border-sky-400 dark:text-sky-400'
                  : isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-400 font-semibold'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{t('analytics_tab')}</span>
            </button>

            <button
              onClick={() => setActiveTab('devices')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'devices'
                  ? 'border-sky-600 text-sky-600 dark:border-sky-400 dark:text-sky-400'
                  : isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-600'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-400 font-semibold'
              }`}
            >
              <Tablet className="w-4 h-4" />
              <span>{t('devices_tab')} ({devices.length})</span>
            </button>
          </nav>
        </div>

        {/* Active Tab View */}
        {activeTab === 'timecards' ? (
          <TimecardsTable
            shifts={timecards}
            employees={employees}
            totalHours={totalHours}
            completedCount={completedShiftsCount}
            inProgressCount={inProgressCount}
            isLoading={isLoading}
            isDark={isDark}
            lastNameOrder={Boolean(settings?.lastNameOrder)}
            onRefresh={loadData}
            onShowToast={onShowToast}
          />
        ) : activeTab === 'employees' ? (
          <EmployeeTable
            employees={employees}
            searchQuery={searchQuery}
            isDark={isDark}
            lastNameOrder={Boolean(settings?.lastNameOrder)}
            onSearchChange={setSearchQuery}
            onAddEmployee={handleAddEmployee}
            onEditEmployee={handleEditEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onResetPin={(emp) => setResetPinEmployee(emp)}
          />
        ) : activeTab === 'analytics' ? (
          <PunctualityAnalytics
            shifts={timecards}
            employees={employees}
            settings={settings}
            isDark={isDark}
          />
        ) : activeTab === 'devices' ? (
          <AuthorizedDevicesTable
            devices={devices}
            isAuthRequired={isAuthRequired}
            isRegistrationLocked={isRegistrationLocked}
            pairingCode={pairingCode}
            isLoading={isLoading}
            isDark={isDark}
            onRefresh={loadData}
            onShowToast={onShowToast}
          />
        ) : (
          <PunchHistoryTable
            punches={punches}
            employees={employees}
            isLoading={isLoading}
            isDark={isDark}
            lastNameOrder={Boolean(settings?.lastNameOrder)}
            onRefresh={loadData}
            onDeletePunch={handleDeletePunch}
            onShowToast={onShowToast}
          />
        )}
      </main>

      {/* Admin Portal Footer */}
      <footer
        className={`py-6 border-t transition-colors ${
          isDark
            ? 'border-slate-800 text-white'
            : 'border-slate-200 text-slate-700'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs sm:text-sm font-medium tracking-wide">
            © 2026 LblueinterLab, Inc.
          </p>
        </div>
      </footer>

      {/* Employee Add/Edit Modal */}
      {isEmployeeModalOpen && (
        <EmployeeModal
          employee={selectedEmployee}
          isDark={isDark}
          onSuccess={(msg) => {
            onShowToast(msg, 'success');
            loadData();
          }}
          onClose={() => setIsEmployeeModalOpen(false)}
        />
      )}

      {/* System Settings Modal */}
      {isSettingsModalOpen && (
        <SettingsModal
          currentSettings={settings}
          currentTheme={adminTheme}
          onSuccess={(msg, updatedSettings) => {
            if (updatedSettings) {
              setSettings(updatedSettings);
              onSettingsUpdated?.(updatedSettings);
            }
            onShowToast(msg, 'success');
            loadData();
          }}
          onClose={() => setIsSettingsModalOpen(false)}
        />
      )}

      {/* Quick Reset PIN Modal */}
      {resetPinEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div
            className={`rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-sm mx-auto relative animate-success transition-colors ${
              isDark ? 'bg-slate-800 text-white border border-slate-700' : 'bg-white text-slate-900 border border-slate-200 shadow-xl'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto mb-3 border border-amber-200 dark:border-transparent">
              <KeyRound className="w-5 h-5" />
            </div>
            <h3 className={`text-lg font-bold text-center ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {t('reset_employee_pin')}
            </h3>
            <p className={`text-xs text-center mb-5 ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
              {t('set_new_pin_for')} <span className={`font-bold ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>{resetPinEmployee.firstName} {resetPinEmployee.lastName}</span> ({t('badge_number')} #{resetPinEmployee.badgeNumber})
            </p>

            <form onSubmit={handleResetPinSubmit} className="space-y-4">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={10}
                  placeholder={t('new_pin_placeholder_dialog')}
                  value={newResetPin}
                  onChange={(e) => setNewResetPin(e.target.value)}
                  className={`w-full px-4 py-2.5 rounded-lg text-center font-mono text-lg focus:ring-2 focus:ring-amber-500 focus:outline-none ${
                    isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                  }`}
                  required
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetPinEmployee(null);
                    setNewResetPin('');
                  }}
                  className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors border ${
                    isDark ? 'bg-slate-700 hover:bg-slate-600 text-slate-200 border-slate-600' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 shadow-2xs'
                  }`}
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isResettingPin}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition-colors flex items-center justify-center"
                >
                  {isResettingPin ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : t('save_pin')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
