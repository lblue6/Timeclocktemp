import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { SupportedLanguage, SystemSettings } from '../../types';
import { api } from '../../services/api';
import { X, Loader2, Settings, ShieldAlert, Eye, EyeOff, RotateCcw, Clock, Tablet, Laptop, Globe, Check, Volume2 } from 'lucide-react';

interface SettingsModalProps {
  currentSettings: SystemSettings | null;
  currentTheme: 'light' | 'dark';
  onSuccess: (message: string, updatedSettings?: SystemSettings) => void;
  onClose: () => void;
}

function calculateGraceRange(targetTimeStr: string, earlyMin: number, lateMin: number) {
  if (!targetTimeStr) return { start: '--', target: '--', end: '--' };
  const parts = targetTimeStr.split(':');
  if (parts.length < 2) return { start: '--', target: '--', end: '--' };
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  const base = new Date();
  base.setHours(h, m, 0, 0);

  const start = new Date(base.getTime() - (earlyMin || 0) * 60000);
  const end = new Date(base.getTime() + (lateMin || 0) * 60000);

  const formatTime = (d: Date) =>
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

  return {
    start: formatTime(start),
    target: formatTime(base),
    end: formatTime(end),
  };
}

type SettingsTab = 'general' | 'rounding' | 'security';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  currentSettings,
  currentTheme,
  onSuccess,
  onClose,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');

  // Supported System Languages configuration (localized in active language)
  const languageOptions: { id: SupportedLanguage; label: string }[] = [
    { id: 'en', label: t('lang_en') },
    { id: 'es', label: t('lang_es') },
    { id: 'fr', label: t('lang_fr') },
  ];
  const [operatingMode, setOperatingMode] = useState<'kiosk' | 'admin'>(
    currentSettings?.operatingMode || 'admin'
  );
  const [companyName, setCompanyName] = useState(currentSettings?.companyName || 'Fibre Drum Sales , Inc.');
  const [timeoutSeconds, setTimeoutSeconds] = useState(currentSettings?.punchSuccessTimeoutSeconds || 4);
  const [thresholdSeconds, setThresholdSeconds] = useState(currentSettings?.duplicatePunchThresholdSeconds || 60);
  const [csvHourRounder, setCsvHourRounder] = useState<boolean>(
    currentSettings?.csvHourRounder !== undefined ? currentSettings.csvHourRounder : true
  );
  const [lastNameOrder, setLastNameOrder] = useState<boolean>(
    Boolean(currentSettings?.lastNameOrder)
  );
  const [punchSound, setPunchSound] = useState<boolean>(
    currentSettings?.punchSound !== undefined ? currentSettings.punchSound : true
  );

  // Punch Time Rounding & Grace Windows states
  const [enablePunchRounding, setEnablePunchRounding] = useState(
    currentSettings?.enablePunchRounding !== undefined ? currentSettings.enablePunchRounding : true
  );
  const [shiftStartTime, setShiftStartTime] = useState(currentSettings?.shiftStartTime || '06:00');
  const [signInEarlyGrace, setSignInEarlyGrace] = useState(currentSettings?.signInEarlyGraceMinutes ?? 10);
  const [signInLateGrace, setSignInLateGrace] = useState(currentSettings?.signInLateGraceMinutes ?? 5);

  const [shiftEndTime, setShiftEndTime] = useState(currentSettings?.shiftEndTime || '16:30');
  const [signOutEarlyGrace, setSignOutEarlyGrace] = useState(currentSettings?.signOutEarlyGraceMinutes ?? 5);
  const [signOutLateGrace, setSignOutLateGrace] = useState(currentSettings?.signOutLateGraceMinutes ?? 10);

  const [saturdayShiftStartTime, setSaturdayShiftStartTime] = useState(
    currentSettings?.saturdayShiftStartTime || '05:00'
  );
  const [saturdayShiftEndTime, setSaturdayShiftEndTime] = useState(
    currentSettings?.saturdayShiftEndTime || '12:00'
  );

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
      // 1. Update general settings
      const res = await api.updateSettings({
        companyName: companyName.trim(),
        operatingMode,
        punchSuccessTimeoutSeconds: timeoutSeconds,
        duplicatePunchThresholdSeconds: thresholdSeconds,
        enablePunchRounding,
        shiftStartTime: shiftStartTime.trim(),
        signInEarlyGraceMinutes: Number(signInEarlyGrace),
        signInLateGraceMinutes: Number(signInLateGrace),
        shiftEndTime: shiftEndTime.trim(),
        signOutEarlyGraceMinutes: Number(signOutEarlyGrace),
        signOutLateGraceMinutes: Number(signOutLateGrace),
        saturdayShiftStartTime: saturdayShiftStartTime.trim(),
        saturdayShiftEndTime: saturdayShiftEndTime.trim(),
        csvHourRounder,
        lastNameOrder,
        punchSound,
      });

      // 2. Update Admin PIN if filled
      if (newAdminPin.trim()) {
        if (newAdminPin !== verifyAdminPin) {
          throw new Error(t('admin_pin_mismatch'));
        }
        if (newAdminPin.length < 4) {
          throw new Error(t('admin_pin_min_length'));
        }
        if (!currentAdminPin) {
          throw new Error(t('enter_current_admin_pin'));
        }
        await api.updateAdminPin(currentAdminPin, newAdminPin);
      }

      // Broadcast instant cross-tab sync event for companyName and settings
      try {
        const channel = new BroadcastChannel('timeclock_sync');
        channel.postMessage({ type: 'SETTINGS_UPDATED', settings: res.data });
        channel.close();
      } catch {
        // Ignore if unsupported
      }

      onSuccess(t('settings_saved_success'), res.data);
      onClose();
    } catch (err: any) {
      setError(err.message || t('settings_save_error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPayrollCycle = async () => {
    const confirmed = window.confirm(t('reset_payroll_confirm'));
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

  const isDark = currentTheme === 'dark';
  const inRange = calculateGraceRange(shiftStartTime, signInEarlyGrace, signInLateGrace);
  const outRange = calculateGraceRange(shiftEndTime, signOutEarlyGrace, signOutLateGrace);
  const satInRange = calculateGraceRange(saturdayShiftStartTime, signInEarlyGrace, signInLateGrace);
  const satOutRange = calculateGraceRange(saturdayShiftEndTime, signOutEarlyGrace, signOutLateGrace);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div
        className={`rounded-2xl shadow-2xl w-full max-w-xl h-[610px] max-h-[90vh] mx-auto relative animate-success transition-colors flex flex-col overflow-hidden ${
          isDark ? 'bg-slate-800 text-white border border-slate-700' : 'bg-white text-slate-900 border border-slate-200 shadow-xl'
        }`}
      >
        {/* Header - Fixed */}
        <div className={`p-6 pb-4 border-b flex-shrink-0 relative ${isDark ? 'border-slate-700' : 'border-slate-200 bg-slate-50/50'}`}>
          <button
            onClick={onClose}
            className={`absolute top-5 right-5 p-1.5 rounded-full transition-colors ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-700' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
            }`}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-3 mb-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDark ? 'bg-slate-700 text-sky-400' : 'bg-sky-50 text-sky-700 border border-sky-200/80'}`}>
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {t('settings')}
              </h3>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
                {t('settings_subtitle')}
              </p>
            </div>
          </div>

          {/* Tab Navigation Controls */}
          <div className={`flex items-center space-x-1 p-1 rounded-xl border ${isDark ? 'bg-slate-900/60 border-slate-700' : 'bg-slate-100 border-slate-200'}`}>
            <button
              type="button"
              onClick={() => setActiveTab('general')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'general'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-xs'
                    : 'bg-white text-sky-700 shadow-xs ring-1 ring-slate-200/80 font-extrabold'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{t('tab_general')}</span>
              {activeTab === 'general' && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('rounding')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'rounding'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-xs'
                    : 'bg-white text-sky-700 shadow-xs ring-1 ring-slate-200/80 font-extrabold'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{t('tab_rounding')}</span>
              {activeTab === 'rounding' && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'security'
                  ? isDark
                    ? 'bg-slate-800 text-sky-400 shadow-xs'
                    : 'bg-white text-sky-700 shadow-xs ring-1 ring-slate-200/80 font-extrabold'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{t('tab_security')}</span>
              {activeTab === 'security' && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Form Body with clean custom scrollbar */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
                {error}
              </div>
            )}

            {/* TAB 1: General */}
            {activeTab === 'general' && (
              <div className="space-y-5">
                {/* Operating Mode (Kiosk Mode vs Admin Mode) */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {t('operating_mode_label')}
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setOperatingMode('kiosk')}
                      className={`p-3.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center space-y-1.5 transition-all text-center ${
                        operatingMode === 'kiosk'
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 shadow-xs ring-1 ring-sky-500'
                          : isDark
                          ? 'border-slate-700 bg-slate-700/50 text-slate-400 hover:text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center space-x-1.5">
                        <Tablet className="w-4 h-4 text-sky-500" />
                        <span>{t('kiosk_mode_title')}</span>
                      </div>
                      <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        {t('kiosk_mode_desc')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOperatingMode('admin')}
                      className={`p-3.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center space-y-1.5 transition-all text-center ${
                        operatingMode === 'admin'
                          ? 'border-sky-500 bg-sky-950/60 text-sky-300 shadow-xs ring-1 ring-sky-500'
                          : isDark
                          ? 'border-slate-700 bg-slate-700/50 text-slate-400 hover:text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center space-x-1.5">
                        <Laptop className="w-4 h-4 text-purple-400" />
                        <span>{t('admin_mode_title')}</span>
                      </div>
                      <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                        {t('admin_mode_desc')}
                      </span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-1.5 pl-1">
                    {t('operating_mode_note')}
                  </p>
                </div>

                {/* Company Name */}
                <div>
                  <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {t('company_name_label')}
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                      isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                    }`}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Success Modal Timeout + Csv Hour Rounder Toggle */}
                  <div className="space-y-3">
                    <div>
                      <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {t('success_timeout_label')}
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={15}
                        value={timeoutSeconds}
                        onChange={(e) => setTimeoutSeconds(parseInt(e.target.value, 10))}
                        className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                          isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                        }`}
                      />
                    </div>

                    {/* Csv Hour Rounder Toggle (Correlated below Success Timeout) */}
                    <div
                      className={`px-3.5 py-2.5 rounded-lg border flex items-center justify-between transition-colors ${
                        isDark
                          ? 'bg-slate-700/50 border-slate-600 text-slate-200'
                          : 'bg-slate-50 border-slate-300 text-slate-800 shadow-2xs'
                      }`}
                    >
                      <span className={`text-xs font-bold tracking-wide ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                        {t('csv_hour_rounder')}
                      </span>
                      <div className="flex items-center">
                        <input
                          id="csv-hour-rounder-toggle"
                          type="checkbox"
                          className="toggle-checkbox-input"
                          checked={csvHourRounder}
                          onChange={(e) => setCsvHourRounder(e.target.checked)}
                        />
                        <label
                          htmlFor="csv-hour-rounder-toggle"
                          className="toggleSwitch"
                          title={t('csv_hour_rounder')}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Duplicate Punch Threshold + Last Name Order Toggle */}
                  <div className="space-y-3">
                    <div>
                      <label className={`block text-xs font-bold uppercase tracking-wider mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {t('duplicate_cooldown_label')}
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={thresholdSeconds}
                        onChange={(e) => setThresholdSeconds(parseInt(e.target.value, 10))}
                        className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                          isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                        }`}
                      />
                    </div>

                    {/* Last Name Order Toggle (Correlated below Duplicate Cooldown) */}
                    <div
                      className={`px-3.5 py-2.5 rounded-lg border flex items-center justify-between transition-colors ${
                        isDark
                          ? 'bg-slate-700/50 border-slate-600 text-slate-200'
                          : 'bg-slate-50 border-slate-300 text-slate-800 shadow-2xs'
                      }`}
                    >
                      <span className={`text-xs font-bold tracking-wide ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                        {t('last_name_order')}
                      </span>
                      <div className="flex items-center">
                        <input
                          id="last-name-order-toggle"
                          type="checkbox"
                          className="toggle-checkbox-input"
                          checked={lastNameOrder}
                          onChange={(e) => setLastNameOrder(e.target.checked)}
                        />
                        <label
                          htmlFor="last-name-order-toggle"
                          className="toggleSwitch"
                          title={t('last_name_order')}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Punch Sound Effect Toggle */}
                <div
                  className={`px-3.5 py-2.5 rounded-lg border flex items-center justify-between transition-colors ${
                    isDark
                      ? 'bg-slate-700/50 border-slate-600 text-slate-200'
                      : 'bg-slate-50 border-slate-300 text-slate-800 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Volume2 className="w-4 h-4 text-sky-500 flex-shrink-0" />
                    <div>
                      <span className={`text-xs font-bold tracking-wide block ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                        {t('punch_sound_effect')}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {t('punch_sound_effect_desc')}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <input
                      id="punch-sound-toggle"
                      type="checkbox"
                      className="toggle-checkbox-input"
                      checked={punchSound}
                      onChange={(e) => setPunchSound(e.target.checked)}
                    />
                    <label
                      htmlFor="punch-sound-toggle"
                      className="toggleSwitch"
                      title={t('punch_sound_effect')}
                    />
                  </div>
                </div>

                {/* System Language Selector */}
                <div>
                  <div className="flex items-center space-x-2 mb-2">
                    <Globe className="w-4 h-4 text-sky-500" />
                    <label className={`block text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {t('system_language')}
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {languageOptions.map((langOpt) => {
                      const isSelected = language === langOpt.id;
                      return (
                        <button
                          key={langOpt.id}
                          type="button"
                          onClick={() => setLanguage(langOpt.id)}
                          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center transition-all text-center relative ${
                            isSelected
                              ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 shadow-xs ring-1 ring-sky-500'
                              : isDark
                              ? 'border-slate-700 bg-slate-700/50 text-slate-300 hover:text-white hover:border-slate-600'
                              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-400'
                          }`}
                        >
                          <span className="font-bold">{langOpt.label}</span>
                          {isSelected && (
                            <div className="absolute top-1.5 right-1.5">
                              <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium mt-1.5 pl-1">
                    {t('language_helper')}
                  </p>
                </div>
              </div>
            )}

            {/* TAB 2: Punch Rounding & Grace Windows */}
            {activeTab === 'rounding' && (
              <div className="space-y-4">
                <div
                  className={`p-4 rounded-xl border transition-colors ${
                    isDark ? 'bg-slate-700/30 border-slate-700' : 'bg-slate-100/70 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2">
                      <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <h4 className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {t('automated_rounding')}
                      </h4>
                    </div>

                    {/* Toggle switch */}
                    <button
                      type="button"
                      onClick={() => setEnablePunchRounding(!enablePunchRounding)}
                      className="flex items-center space-x-2 cursor-pointer select-none focus:outline-none"
                    >
                      <span className={`text-xs font-bold ${enablePunchRounding ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500'}`}>
                        {enablePunchRounding ? t('active_badge') : t('disabled_badge')}
                      </span>
                      <div
                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                          enablePunchRounding ? 'bg-sky-600' : isDark ? 'bg-slate-600' : 'bg-slate-300'
                        }`}
                      >
                        <div
                          className={`bg-white w-4 h-4 rounded-full shadow-xs transform transition-transform ${
                            enablePunchRounding ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </div>
                    </button>
                  </div>

                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
                    {t('rounding_description')}
                  </p>
                </div>

                {enablePunchRounding ? (
                  <div className="space-y-4">
                    {/* Sign In Schedule Card */}
                    <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200 shadow-2xs'}`}>
                      <div className="flex items-center space-x-1.5 mb-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                          {t('shift_start_time')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('scheduled_start')}
                          </label>
                          <input
                            type="time"
                            value={shiftStartTime}
                            onChange={(e) => setShiftStartTime(e.target.value)}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>

                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('early_window')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={signInEarlyGrace}
                            onChange={(e) => setSignInEarlyGrace(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>

                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('late_window')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={signInLateGrace}
                            onChange={(e) => setSignInLateGrace(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="mt-3 text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-900/50 p-2.5 rounded-lg font-semibold">
                        {language === 'es'
                          ? `Cualquier fichaje entre ${inRange.start} y ${inRange.end} se registrará como ${inRange.target}.`
                          : language === 'fr'
                          ? `Tout pointage entre ${inRange.start} et ${inRange.end} sera enregistré à ${inRange.target}.`
                          : `Any punch between ${inRange.start} and ${inRange.end} will be recorded as ${inRange.target}.`}
                      </div>
                    </div>

                    {/* Sign Out Schedule Card */}
                    <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200 shadow-2xs'}`}>
                      <div className="flex items-center space-x-1.5 mb-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                        <span className="text-xs font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wider">
                          {t('shift_end_time')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('scheduled_end')}
                          </label>
                          <input
                            type="time"
                            value={shiftEndTime}
                            onChange={(e) => setShiftEndTime(e.target.value)}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>

                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('early_window')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={signOutEarlyGrace}
                            onChange={(e) => setSignOutEarlyGrace(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>

                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('late_window')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={signOutLateGrace}
                            onChange={(e) => setSignOutLateGrace(Math.max(0, parseInt(e.target.value, 10) || 0))}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="mt-3 text-[11px] text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-300 dark:border-sky-900/50 p-2.5 rounded-lg font-semibold">
                        {language === 'es'
                          ? `Cualquier fichaje entre ${outRange.start} y ${outRange.end} se registrará como ${outRange.target}.`
                          : language === 'fr'
                          ? `Tout pointage entre ${outRange.start} et ${outRange.end} sera enregistré à ${outRange.target}.`
                          : `Any punch between ${outRange.start} and ${outRange.end} will be recorded as ${outRange.target}.`}
                      </div>
                    </div>

                    {/* Saturday Schedule Card (5:00 AM - 12:00 PM) */}
                    <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200 shadow-2xs'}`}>
                      <div className="flex items-center space-x-1.5 mb-3">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                          {t('saturday_shift_schedule')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('saturday_start_time')}
                          </label>
                          <input
                            type="time"
                            value={saturdayShiftStartTime}
                            onChange={(e) => setSaturdayShiftStartTime(e.target.value)}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>

                        <div>
                          <label className={`block text-[11px] font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            {t('saturday_end_time')}
                          </label>
                          <input
                            type="time"
                            value={saturdayShiftEndTime}
                            onChange={(e) => setSaturdayShiftEndTime(e.target.value)}
                            className={`w-full px-2.5 py-2 rounded-lg border text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                              isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="mt-3 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-900/50 p-2.5 rounded-lg font-semibold space-y-1">
                        <div>
                          {language === 'es'
                            ? `Entrada Sábado: entre ${satInRange.start} y ${satInRange.end} → ${satInRange.target} (Late después de ${satInRange.end}).`
                            : language === 'fr'
                            ? `Arrivée Samedi : entre ${satInRange.start} et ${satInRange.end} → ${satInRange.target} (En retard après ${satInRange.end}).`
                            : `Saturday Sign In: between ${satInRange.start} and ${satInRange.end} → ${satInRange.target} (Late after ${satInRange.end}).`}
                        </div>
                        <div>
                          {language === 'es'
                            ? `Salida Sábado: entre ${satOutRange.start} y ${satOutRange.end} → ${satOutRange.target}.`
                            : language === 'fr'
                            ? `Départ Samedi : entre ${satOutRange.start} et ${satOutRange.end} → ${satOutRange.target}.`
                            : `Saturday Sign Out: between ${satOutRange.start} and ${satOutRange.end} → ${satOutRange.target}.`}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`p-8 text-center rounded-xl border ${isDark ? 'border-slate-700 bg-slate-800/40' : 'border-slate-200 bg-slate-50'}`}>
                    <Clock className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-60" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('disabled_badge')}</p>
                    <p className="text-xs text-slate-500 mt-1">{t('rounding_description')}</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Security & Payroll Cycle */}
            {activeTab === 'security' && (
              <div className="space-y-5">
                {/* Admin PIN Change Section */}
                <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-700/30 border-slate-700' : 'bg-slate-100/60 border-slate-200'}`}>
                  <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 flex items-center space-x-1.5 ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>
                    <ShieldAlert className="w-4 h-4 text-amber-500" />
                    <span>{t('change_admin_pin')}</span>
                  </h4>

                  <div className="space-y-3">
                    {/* Current PIN */}
                    <div className="relative">
                      <input
                        type={showCurrentPin ? 'text' : 'password'}
                        placeholder={t('current_admin_pin')}
                        value={currentAdminPin}
                        onChange={(e) => setCurrentAdminPin(e.target.value)}
                        className={`w-full px-3.5 py-2.5 pr-10 rounded-lg text-xs font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                          isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPin(!showCurrentPin)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 focus:outline-none"
                      >
                        {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* New & Verify PIN */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="relative">
                        <input
                          type={showNewPin ? 'text' : 'password'}
                          placeholder={t('new_admin_pin')}
                          value={newAdminPin}
                          onChange={(e) => setNewAdminPin(e.target.value)}
                          className={`w-full px-3.5 py-2.5 pr-10 rounded-lg text-xs font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                            isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPin(!showNewPin)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 focus:outline-none"
                        >
                          {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      <div className="relative">
                        <input
                          type={showVerifyPin ? 'text' : 'password'}
                          placeholder={t('verify_admin_pin')}
                          value={verifyAdminPin}
                          onChange={(e) => setVerifyAdminPin(e.target.value)}
                          className={`w-full px-3.5 py-2.5 pr-10 rounded-lg text-xs font-medium focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                            isDark ? 'bg-slate-700 border border-slate-600 text-white' : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowVerifyPin(!showVerifyPin)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 focus:outline-none"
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
                    : 'bg-rose-50 border-rose-200'
                }`}>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider flex items-center space-x-1.5">
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('reset_payroll_cycle')}</span>
                      </h4>
                      <p className="text-[11px] text-rose-900/80 dark:text-slate-400 mt-1 leading-relaxed font-medium">
                        {t('reset_payroll_desc')}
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
                      <span>{t('reset_payroll_btn')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer - Fixed */}
          <div className={`p-4 sm:px-6 flex items-center justify-end space-x-3 border-t flex-shrink-0 ${
            isDark ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50'
          }`}>
            <button
              type="button"
              onClick={onClose}
              className={`px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                isDark ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 shadow-2xs'
              }`}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 active:bg-sky-800 rounded-lg shadow-xs transition-colors flex items-center space-x-2"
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
