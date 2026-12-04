import React, { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';
import { useLanguage } from '../../context/LanguageContext';
import { AdminSession, Branch, Employee, Punch, TimecardShift, AuthorizedDevice, SystemSettings } from '../../types';
import { api } from '../../services/api';
import { EmployeeTable } from './EmployeeTable';
import { EmployeeModal } from './EmployeeModal';
import { TimecardsTable } from './TimecardsTable';
import { PunchHistoryTable } from './PunchHistoryTable';
import { PunctualityAnalytics } from './PunctualityAnalytics';
import { AuthorizedDevicesTable } from './AuthorizedDevicesTable';
import { SettingsModal } from './SettingsModal';
import { BranchManagementModal } from './BranchManagementModal';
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
  Building2,
} from 'lucide-react';

interface AdminDashboardProps {
  adminSession?: AdminSession;
  onBackToKiosk: () => void;
  onSwitchRole?: () => void;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onSettingsUpdated?: (settings: SystemSettings) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminSession,
  onBackToKiosk,
  onSwitchRole,
  onShowToast,
  onSettingsUpdated,
}) => {
  const { t } = useLanguage();
  const isCorporateAdmin = !adminSession || adminSession.role === 'CORPORATE_ADMIN';
  const lockedBranchId = !isCorporateAdmin && adminSession?.branchId ? adminSession.branchId : null;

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
  const [branches, setBranches] = useState<Branch[]>([]);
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
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [resetPinEmployee, setResetPinEmployee] = useState<Employee | null>(null);
  const [newResetPin, setNewResetPin] = useState('');
  const [isResettingPin, setIsResettingPin] = useState(false);

  // Ensure Branch Managers cannot stay on Corporate-only tabs (e.g. Devices)
  useEffect(() => {
    if (!isCorporateAdmin && activeTab === 'devices') {
      setActiveTab('timecards');
    }
  }, [isCorporateAdmin, activeTab]);

  // Load all dashboard data with optional silent background refresh
  const loadData = async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    try {
      const [branchRes, empRes, punchRes, timecardRes, deviceRes, setRes] = await Promise.all([
        api.getBranches(),
        api.getEmployees(searchQuery, undefined, lockedBranchId ?? undefined),
        api.getPunches({}),
        api.getTimecards({ branchId: lockedBranchId ?? undefined }),
        api.getAuthorizedDevices(),
        api.getSettings(),
      ]);

      const scopedEmployees = empRes.data || [];
      const scopedEmployeeIds = new Set(scopedEmployees.map((e) => e.id));
      const allPunches = punchRes.data?.punches || [];
      const scopedPunches = lockedBranchId
        ? allPunches.filter((p) => scopedEmployeeIds.has(p.employeeId))
        : allPunches;

      setBranches(branchRes.data || []);
      setEmployees(scopedEmployees);
      setPunches(scopedPunches);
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
      eventSource.addEventListener('BRANCH_UPDATED', handleLiveEvent);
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
  }, [searchQuery, lockedBranchId]);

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
    <div className={`min-h-screen flex flex-col overflow-x-hidden surestaff-admin ${isDark ? 'dark bg-[#101316] text-white' : 'bg-[#F1F1F1] text-black'}`}>
      {/* Top SURESTAFF Brand Accent Line */}
      <div
        className="h-1 w-full shrink-0"
        style={{ background: 'linear-gradient(90deg, #B50141 0%, #E90152 55%, #2E799E 100%)' }}
      />

      {/* Top Navbar */}
      <header
        className={`border-b sticky top-0 z-30 shadow-xs ${
          isDark
            ? 'bg-[#181C20] border-[#2E343B]'
            : 'bg-white border-neutral-200'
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
                      ? 'bg-[#24292E] hover:bg-[#2E343B] text-neutral-200 border-[#2E343B] hover:border-[#E90152]/40'
                      : 'bg-[#F8F8F9] hover:bg-[#B50141]/10 text-neutral-800 hover:text-[#B50141] border-neutral-300 hover:border-[#B50141]/30 shadow-2xs'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('back_to_terminal')}</span>
                </button>
                <div className={`h-7 w-px shrink-0 ${isDark ? 'bg-[#2E343B]' : 'bg-neutral-300'}`} />
              </>
            )}

            {/* Official App Brand Monogram Icon ("TC") & Fixed Application Title */}
            <div className="flex items-center space-x-2.5 min-w-0">
              <div
                aria-label="Time Clock Temp"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-black border-2 border-[#B50141] text-white font-extrabold text-sm sm:text-base tracking-tight flex items-center justify-center select-none shrink-0 shadow-xs"
              >
                TC
              </div>
              <span
                className={`text-lg sm:text-2xl font-extrabold tracking-tight truncate ${
                  isDark ? 'text-white' : 'text-black'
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
                  isDark ? 'text-white' : 'text-black'
                }`}
              >
                {settings?.companyName || t('company_name')}{' '}
                <span
                  className={
                    isDark
                      ? 'text-neutral-400 font-normal text-xs lg:text-sm'
                      : 'text-neutral-500 font-medium text-xs lg:text-sm'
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
                  ? 'text-amber-400 bg-[#24292E] hover:bg-[#2E343B] border-[#2E343B] hover:border-[#E90152]/40'
                  : 'text-neutral-700 hover:text-[#B50141] hover:bg-[#B50141]/10 border-neutral-300 hover:border-[#B50141]/30 bg-white shadow-2xs'
              }`}
              title={isDark ? t('switch_to_light') : t('switch_to_dark')}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isCorporateAdmin && (
              <>
                <button
                  onClick={() => setIsBranchModalOpen(true)}
                  className={`px-3 py-2 rounded-lg transition-colors flex items-center space-x-1.5 text-xs font-semibold border ${
                    isDark
                      ? 'text-neutral-200 bg-[#24292E] hover:bg-[#2E343B] border-[#2E343B] hover:border-[#E90152]/40'
                      : 'text-neutral-800 hover:text-[#B50141] hover:bg-[#B50141]/10 border-neutral-300 hover:border-[#B50141]/30 bg-white shadow-2xs'
                  }`}
                  title={t('manage_branches')}
                >
                  <Building2 className="w-4 h-4" />
                  <span className="hidden sm:inline">{t('manage_branches')}</span>
                </button>

                <button
                  onClick={() => setIsSettingsModalOpen(true)}
                  className={`px-3 py-2 rounded-lg transition-colors flex items-center space-x-1.5 text-xs font-semibold border ${
                    isDark
                      ? 'text-neutral-200 bg-[#24292E] hover:bg-[#2E343B] border-[#2E343B] hover:border-[#E90152]/40'
                      : 'text-neutral-800 hover:text-[#B50141] hover:bg-[#B50141]/10 border-neutral-300 hover:border-[#B50141]/30 bg-white shadow-2xs'
                  }`}
                  title="System Settings"
                >
                  <Settings className="w-4 h-4" />
                  <span className="hidden sm:inline">{t('settings')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {/* Total Worked Hours (SURESTAFF Crimson Primary) */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-[#1D2124] border-[#2E343B] text-white' : 'bg-white border-neutral-200 text-black shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                {t('total_worked_hours')}
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#B50141] dark:text-[#E90152] mt-1">
                {totalHours.toFixed(1)}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>{t('hrs')}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] flex items-center justify-center border border-[#B50141]/30 dark:border-[#E90152]/40">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          {/* Active Employees (Semantic Emerald Green preserved) */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-[#1D2124] border-[#2E343B] text-white' : 'bg-white border-neutral-200 text-black shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                {t('active_staff')}
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {activeEmployees}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>/ {totalEmployees}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/60 dark:border-transparent">
              <UserCheck className="w-6 h-6" />
            </div>
          </div>

          {/* Total Employees */}
          <div
            className={`p-5 rounded-2xl shadow-xs border transition-colors flex items-center justify-between ${
              isDark ? 'bg-[#1D2124] border-[#2E343B] text-white' : 'bg-white border-neutral-200 text-black shadow-sm'
            }`}
          >
            <div>
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                {t('workforce_roster')}
              </p>
              <h3 className={`text-2xl sm:text-3xl font-extrabold mt-1 ${isDark ? 'text-white' : 'text-black'}`}>
                {totalEmployees}{' '}
                <span className={`text-xs font-semibold ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>{t('employees_label')}</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-[#F1F1F1] dark:bg-[#24292E] text-neutral-700 dark:text-neutral-300 flex items-center justify-center border border-neutral-200 dark:border-[#2E343B]">
              <Users className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className={`border-b ${isDark ? 'border-[#2E343B]' : 'border-neutral-300'}`}>
          <nav className="flex space-x-6 sm:space-x-8 overflow-x-auto" aria-label="Tabs">
            <button
              onClick={() => setActiveTab('timecards')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'timecards'
                  ? 'border-[#B50141] text-[#B50141] dark:border-[#E90152] dark:text-[#E90152]'
                  : isDark
                  ? 'border-transparent text-neutral-400 hover:text-white hover:border-neutral-600'
                  : 'border-transparent text-neutral-600 hover:text-black hover:border-neutral-400 font-semibold'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>{t('timecards_tab')}</span>
            </button>

            <button
              onClick={() => setActiveTab('employees')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'employees'
                  ? 'border-[#B50141] text-[#B50141] dark:border-[#E90152] dark:text-[#E90152]'
                  : isDark
                  ? 'border-transparent text-neutral-400 hover:text-white hover:border-neutral-600'
                  : 'border-transparent text-neutral-600 hover:text-black hover:border-neutral-400 font-semibold'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>{t('employees_tab')} ({employees.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('punches')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'punches'
                  ? 'border-[#B50141] text-[#B50141] dark:border-[#E90152] dark:text-[#E90152]'
                  : isDark
                  ? 'border-transparent text-neutral-400 hover:text-white hover:border-neutral-600'
                  : 'border-transparent text-neutral-600 hover:text-black hover:border-neutral-400 font-semibold'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{t('punch_history_tab')} ({punches.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                activeTab === 'analytics'
                  ? 'border-[#B50141] text-[#B50141] dark:border-[#E90152] dark:text-[#E90152]'
                  : isDark
                  ? 'border-transparent text-neutral-400 hover:text-white hover:border-neutral-600'
                  : 'border-transparent text-neutral-600 hover:text-black hover:border-neutral-400 font-semibold'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>{t('analytics_tab')}</span>
            </button>

            {isCorporateAdmin && (
              <button
                onClick={() => setActiveTab('devices')}
                className={`py-3 px-1 border-b-2 font-bold text-sm flex items-center space-x-2 whitespace-nowrap transition-all ${
                  activeTab === 'devices'
                    ? 'border-[#B50141] text-[#B50141] dark:border-[#E90152] dark:text-[#E90152]'
                    : isDark
                    ? 'border-transparent text-neutral-400 hover:text-white hover:border-neutral-600'
                    : 'border-transparent text-neutral-600 hover:text-black hover:border-neutral-400 font-semibold'
                }`}
              >
                <Tablet className="w-4 h-4" />
                <span>{t('devices_tab')} ({devices.length})</span>
              </button>
            )}
          </nav>
        </div>

        {/* Active Tab View */}
        {activeTab === 'timecards' ? (
          <TimecardsTable
            shifts={timecards}
            employees={employees}
            branches={branches}
            adminSession={adminSession}
            lockedBranchId={lockedBranchId}
            totalHours={totalHours}
            completedCount={completedShiftsCount}
            inProgressCount={inProgressCount}
            isLoading={isLoading}
            isDark={isDark}
            lastNameOrder={Boolean(settings?.lastNameOrder)}
            onSwitchRole={onSwitchRole}
            onRefresh={loadData}
            onShowToast={onShowToast}
          />
        ) : activeTab === 'employees' ? (
          <EmployeeTable
            employees={employees}
            branches={branches}
            lockedBranchId={lockedBranchId}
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
            branches={branches}
            lockedBranchId={lockedBranchId}
            settings={settings}
            isDark={isDark}
          />
        ) : activeTab === 'devices' ? (
          <AuthorizedDevicesTable
            devices={devices}
            branches={branches}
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
            ? 'border-[#2E343B] text-neutral-300'
            : 'border-neutral-200 text-neutral-700'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs sm:text-sm font-medium tracking-wide">
            © 2026 LblueinterLab, LLC
          </p>
        </div>
      </footer>

      {/* Employee Add/Edit Modal */}
      {isEmployeeModalOpen && (
        <EmployeeModal
          employee={selectedEmployee}
          branches={branches}
          lockedBranchId={lockedBranchId}
          existingCompanies={Array.from(
            new Set(
              employees
                .map((e) => e.department?.trim())
                .filter((d): d is string => Boolean(d))
            )
          ).sort((a, b) => a.localeCompare(b))}
          existingIndustries={Array.from(
            new Set(
              employees
                .map((e) => e.industry?.trim())
                .filter((ind): ind is string => Boolean(ind))
            )
          ).sort((a, b) => a.localeCompare(b))}
          existingWorkAreas={Array.from(
            new Set(
              employees
                .map((e) => e.workArea?.trim())
                .filter((area): area is string => Boolean(area))
            )
          ).sort((a, b) => a.localeCompare(b))}
          isDark={isDark}
          onSuccess={(msg) => {
            onShowToast(msg, 'success');
            loadData();
          }}
          onClose={() => setIsEmployeeModalOpen(false)}
        />
      )}

      {/* Branch Management Modal */}
      {isBranchModalOpen && (
        <BranchManagementModal
          branches={branches}
          isDark={isDark}
          onChanged={(msg) => {
            onShowToast(msg, 'success');
            loadData();
          }}
          onClose={() => setIsBranchModalOpen(false)}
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
              isDark ? 'bg-[#1D2124] text-white border border-[#2E343B]' : 'bg-white text-black border border-neutral-200 shadow-xl'
            }`}
          >
            <div className="w-10 h-10 rounded-xl bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] flex items-center justify-center mx-auto mb-3 border border-[#B50141]/30 dark:border-[#E90152]/40">
              <KeyRound className="w-5 h-5" />
            </div>
            <h3 className={`text-lg font-bold text-center ${isDark ? 'text-white' : 'text-black'}`}>
              {t('reset_employee_pin')}
            </h3>
            <p className={`text-xs text-center mb-5 ${isDark ? 'text-neutral-400' : 'text-neutral-600 font-medium'}`}>
              {t('set_new_pin_for')} <span className={`font-bold ${isDark ? 'text-[#E90152]' : 'text-[#B50141]'}`}>{resetPinEmployee.firstName} {resetPinEmployee.lastName}</span> ({t('badge_number')} #{resetPinEmployee.badgeNumber})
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
                  className={`w-full px-4 py-2.5 rounded-lg text-center font-mono text-lg focus:ring-2 focus:ring-[#B50141] dark:focus:ring-[#E90152] focus:border-[#B50141] focus:outline-none ${
                    isDark ? 'bg-[#24292E] border border-[#2E343B] text-white' : 'bg-white border border-neutral-300 text-black shadow-2xs'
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
                    isDark ? 'bg-[#24292E] hover:bg-[#2E343B] text-neutral-200 border-[#2E343B]' : 'bg-[#F1F1F1] hover:bg-neutral-200 text-neutral-800 border-neutral-300 shadow-2xs'
                  }`}
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isResettingPin}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#B50141] hover:bg-[#E90152] active:bg-[#960035] rounded-lg shadow-sm transition-colors flex items-center justify-center"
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
