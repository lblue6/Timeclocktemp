import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { SystemSettings } from '../../types';
import { api } from '../../services/api';
import { X, Loader2, Settings, ShieldAlert, Sun, Moon, Eye, EyeOff, RotateCcw } from 'lucide-react';

interface SettingsModalProps {
  currentSettings: SystemSettings | null;
  currentTheme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentSettings,
  currentTheme,
  onThemeChange,
  onSuccess,
  onClose,
}) => {
  const { t } = useLanguage();
  const [theme, setTheme] = useState<'light' | 'dark'>(currentTheme);
  const [companyName, setCompanyName] = useState(currentSettings?.companyName || 'Fibre Drum Sales , Inc.');
  const [timeoutSeconds, setTimeoutSeconds] = useState(currentSettings?.punchSuccessTimeoutSeconds || 4);
  const [thresholdSeconds, setThresholdSeconds] = useState(currentSettings?.duplicatePunchThresholdSeconds || 60);

  // Admin PIN change fields
  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [verifyAdminPin, setVerifyAdminPin] = useState('');

  // Eye toggle states
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showVerifyPin, setShowVerifyPin] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResettingData, setIsResettingData] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      // 1. Update theme in localStorage & callback
      localStorage.setItem('admin_portal_theme', theme);
      onThemeChange(theme);

      // 2. Update general settings
      await api.updateSettings({
        companyName: companyName.trim(),
        punchSuccessTimeoutSeconds: timeoutSeconds,
        duplicatePunchThresholdSeconds: thresholdSeconds,
      });

      // 3. Update Admin PIN if filled
      if (newAdminPin.trim()) {
        if (newAdminPin !== verifyAdminPin) {
          throw new Error('New Admin PIN and confirmation do not match.');
        }
        if (newAdminPin.length < 4) {
          throw new Error('New Admin PIN must be at least 4 digits.');
        }
        if (!currentAdminPin) {
          throw new Error('Please enter Current Admin PIN to change it.');
        }
        await api.updateAdminPin(currentAdminPin, newAdminPin);
      }

      onSuccess('System settings updated successfully.');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to update system settings.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPayrollCycle = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to start a brand new payroll cycle?\n\nThis will clear all past punches and timecards so the system records clean data from this moment forward.\n\nAll 13 employee accounts (001-013) and PINs will remain safe.'
    );
    if (!confirmed) return;

    setIsResettingData(true);
    setError(null);
    try {
      const res = await api.resetPunchHistory();
      onSuccess(res.message || 'Time clock data reset. New payroll cycle started!');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to reset time clock history.');
    } finally {
      setIsResettingData(false);
    }
  };

  const isDark = theme === 'dark';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className={`rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-lg mx-auto relative animate-success my-8 transition-colors ${
          isDark ? 'bg-slate-800 text-white border border-slate-700' : 'bg-white text-slate-800'
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-5 right-5 p-1.5 rounded-full transition-colors ${
            isDark ? 'text-slate-400 hover:text-white hover:bg-slate-700' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
          }`}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-6">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDark ? 'bg-slate-700 text-sky-400' : 'bg-slate-100 text-slate-700'}`}>
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-gray-800'}`}>
              {t('settings')}
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
              Configure portal appearance, timeouts, payroll cycle, and credentials
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Admin Portal Theme (Light / Dark Mode) */}
          <div>
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-300' : 'text-gray-600'}`}>
              Admin Portal Appearance
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-2 transition-all ${
                  theme === 'light'
                    ? 'border-sky-500 bg-sky-50 text-sky-700 shadow-xs'
                    : isDark
                    ? 'border-slate-700 bg-slate-700/50 text-slate-400 hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-500" />
                <span>Light Mode</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center space-x-2 transition-all ${
                  theme === 'dark'
                    ? 'border-sky-500 bg-sky-950/60 text-sky-300 shadow-xs ring-1 ring-sky-500'
                    : isDark
                    ? 'border-slate-700 bg-slate-700/50 text-slate-400 hover:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                <Moon className="w-4 h-4 text-sky-400" />
                <span>Dark Mode</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 pl-1">
              * This appearance theme applies exclusively to the Admin Portal.
            </p>
          </div>

          {/* Company Name */}
          <div>
            <label className={`block text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-slate-300' : 'text-gray-600'}`}>
              Company Name (Kiosk Title)
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className={`w-full px-3.5 py-2.5 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-300 text-gray-900'
              }`}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Success Modal Timeout */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-slate-300' : 'text-gray-600'}`}>
                Success Timeout (Seconds)
              </label>
              <input
                type="number"
                min={2}
                max={15}
                value={timeoutSeconds}
                onChange={(e) => setTimeoutSeconds(parseInt(e.target.value, 10))}
                className={`w-full px-3.5 py-2.5 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                  isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-300 text-gray-900'
                }`}
              />
            </div>

            {/* Duplicate Punch Threshold */}
            <div>
              <label className={`block text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-slate-300' : 'text-gray-600'}`}>
                Duplicate Cooldown (Seconds)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={thresholdSeconds}
                onChange={(e) => setThresholdSeconds(parseInt(e.target.value, 10))}
                className={`w-full px-3.5 py-2.5 rounded-lg text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                  isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-300 text-gray-900'
                }`}
              />
            </div>
          </div>

          {/* Admin PIN Change Section */}
          <div className={`pt-4 border-t ${isDark ? 'border-slate-700' : 'border-gray-100'}`}>
            <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center space-x-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              <span>Change Admin Portal PIN</span>
            </h4>

            <div className="space-y-3">
              {/* Current PIN */}
              <div className="relative">
                <input
                  type={showCurrentPin ? 'text' : 'password'}
                  placeholder="Current Admin PIN"
                  value={currentAdminPin}
                  onChange={(e) => setCurrentAdminPin(e.target.value)}
                  className={`w-full px-3.5 py-2 pr-10 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                    isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-200 text-gray-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPin(!showCurrentPin)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 focus:outline-none"
                >
                  {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* New & Verify PIN */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <input
                    type={showNewPin ? 'text' : 'password'}
                    placeholder="New Admin PIN"
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value)}
                    className={`w-full px-3.5 py-2 pr-10 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                      isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-200 text-gray-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPin(!showNewPin)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 focus:outline-none"
                  >
                    {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showVerifyPin ? 'text' : 'password'}
                    placeholder="Verify New PIN"
                    value={verifyAdminPin}
                    onChange={(e) => setVerifyAdminPin(e.target.value)}
                    className={`w-full px-3.5 py-2 pr-10 rounded-lg text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                      isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-gray-50 border border-gray-200 text-gray-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowVerifyPin(!showVerifyPin)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 focus:outline-none"
                  >
                    {showVerifyPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Payroll Cycle & Data Reset Section */}
          <div className={`p-4 rounded-xl border transition-colors ${
            isDark
              ? 'bg-rose-950/20 border-rose-900/50'
              : 'bg-rose-50/60 border-rose-200'
          }`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center space-x-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start New Payroll Cycle / Reset Clock Data</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Clears past test punches and timecards so the system begins recording clean shift data from this exact moment forward. All 13 employee profiles (001-013) and PINs remain safe.
                </p>
              </div>

              <button
                type="button"
                disabled={isResettingData}
                onClick={handleResetPayrollCycle}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-xs transition-all whitespace-nowrap flex items-center space-x-1.5 flex-shrink-0"
              >
                {isResettingData ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>Reset & Start Cycle</span>
              </button>
            </div>
          </div>

          <div className={`pt-5 flex items-center justify-end space-x-3 border-t ${isDark ? 'border-slate-700' : 'border-gray-100'}`}>
            <button
              type="button"
              onClick={onClose}
              className={`px-5 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                isDark ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
              }`}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 text-sm font-medium text-white bg-sky-600 hover:bg-sky-700 rounded-lg shadow-sm transition-colors flex items-center space-x-2"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <span>{t('save_changes')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
