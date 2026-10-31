import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { SupportedLanguage, PunchType } from '../../types';
import { preloadStampSound, playPunchStampSound } from '../../utils/audioUtils';
import {
  ShieldCheck,
  ChevronDown,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';

interface PunchScreenProps {
  companyName?: string;
  showAdminButton?: boolean;
  punchSoundEnabled?: boolean;
  onPunchSuccess: (data: {
    formattedTime: string;
    employeeName: string;
    punchType: PunchType;
    shiftDuration?: string;
  }) => void;
  onOpenChangePin: (badgeNumber?: string) => void;
  onOpenAdmin: () => void;
}

export const PunchScreen: React.FC<PunchScreenProps> = ({
  companyName,
  showAdminButton = true,
  punchSoundEnabled = true,
  onPunchSuccess,
  onOpenChangePin,
  onOpenAdmin,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const [badgeNumber, setBadgeNumber] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Reference for badge input to refocus after auto-clearing inputs
  const badgeInputRef = useRef<HTMLInputElement>(null);

  // Live dynamic clock displayed under the company title (e.g. "Wed, Aug 19 5:57 AM")
  const [currentDateTime, setCurrentDateTime] = useState<string>('');

  useEffect(() => {
    preloadStampSound();
  }, []);

  useEffect(() => {
    const localeTag = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';
    const updateTime = () => {
      const now = new Date();
      const weekday = now.toLocaleDateString(localeTag, { weekday: 'short' });
      const month = now.toLocaleDateString(localeTag, { month: 'short' });
      const day = now.getDate();
      const timeStr = now.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
      const capMonth = month.charAt(0).toUpperCase() + month.slice(1);
      setCurrentDateTime(`${capWeekday}, ${capMonth} ${day} ${timeStr}`);
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, [language]);

  // Auto-dismiss alert notification after 5 seconds AND clear inputs
  useEffect(() => {
    if (!error) return;

    const timer = setTimeout(() => {
      setError(null);
      setBadgeNumber('');
      setPin('');
      badgeInputRef.current?.focus();
    }, 5000);

    return () => clearTimeout(timer);
  }, [error]);

  // Handle Punch Submission
  const handlePunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanBadge = badgeNumber.trim();
    const cleanPin = pin.trim();

    if (!cleanBadge || !cleanPin) {
      setError(t('fill_all_fields'));
      return;
    }

    setIsLoading(true);

    try {
      const response = await api.createPunch(cleanBadge, cleanPin, undefined, undefined, language);

      if (response.success && response.data) {
        if (punchSoundEnabled) {
          playPunchStampSound();
        }

        // Broadcast instant cross-tab sync event
        try {
          const channel = new BroadcastChannel('timeclock_sync');
          channel.postMessage({ type: 'PUNCH_SYNC', badge: cleanBadge });
          channel.close();
        } catch (e) {
          // Ignore if unsupported
        }

        onPunchSuccess({
          formattedTime: response.formattedTime,
          employeeName: response.employeeName,
          punchType: response.punchType,
          shiftDuration: response.shiftDuration,
        });
        setBadgeNumber('');
        setPin('');
      } else {
        setError(t('invalid_credentials'));
      }
    } catch (err: any) {
      const errorMsg = err.message || t('invalid_credentials');
      setError(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#2A2E35] selection:bg-[#00A3FF] selection:text-white">
      {/* Main Terminal Container Card */}
      <div className="bg-white rounded-xl shadow-2xl p-8 sm:p-10 w-full max-w-[420px] mx-auto animate-fadeIn">
        {/* Header: Company Name, Centered Subtitle, & Live Date/Time */}
        <div className="text-center mb-6">
          <h1 className="text-2xl sm:text-[26px] font-semibold text-slate-800 tracking-tight">
            {companyName || 'Fibre Drum Sales , Inc.'}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 font-semibold tracking-wide mt-1">
            {t('temporary_employee')}
          </p>

          <p className="text-sm sm:text-base text-slate-500 font-medium mt-1">
            {currentDateTime || 'Wed, Aug 19 5:57 AM'}
          </p>
        </div>

        {/* Punch Login Form */}
        <form onSubmit={handlePunch} className="space-y-4">
          {/* Badge Number Field */}
          <div>
            <label
              htmlFor="kiosk-badge-number"
              className="block text-slate-700 text-sm font-semibold mb-1.5 text-left"
            >
              {t('badge_number')}
            </label>
            <input
              id="kiosk-badge-number"
              name="badgeNumber"
              ref={badgeInputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              autoFocus
              value={badgeNumber}
              onChange={(e) => {
                setBadgeNumber(e.target.value);
                if (error) setError(null);
              }}
              // Applies active blue border and diffused blue drop-shadow when focused for typing
              className="w-full px-3.5 py-2.5 bg-white border border-[#B0D5EC] rounded-md text-slate-900 text-base transition-all duration-200 ease-out focus:outline-none focus:border-[#00A3FF] focus:ring-0 focus:shadow-input-focus"
              disabled={isLoading}
              required
            />
          </div>

          {/* PIN Number Field with Eye Show/Hide Toggle */}
          <div>
            <label
              htmlFor="kiosk-pin-number"
              className="block text-slate-700 text-sm font-semibold mb-1.5 text-left"
            >
              {t('pin_number')}
            </label>
            <div className="relative">
              <input
                id="kiosk-pin-number"
                name="pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={10}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  if (error) setError(null);
                }}
                // Applies active blue border and diffused blue drop-shadow when focused for typing
                className="w-full px-3.5 py-2.5 bg-white border border-[#B0D5EC] rounded-md text-slate-900 text-base transition-all duration-200 ease-out focus:outline-none focus:border-[#00A3FF] focus:ring-0 focus:shadow-input-focus pr-10"
                disabled={isLoading}
                required
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showPin}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 focus:outline-none"
                title={showPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Localized Language Selector (Language / Idioma / Langue) */}
          <div>
            <label
              htmlFor="kiosk-language-select"
              className="block text-slate-700 text-sm font-semibold mb-1.5 text-left"
            >
              {t('language_label')}
            </label>
            <div className="relative">
              <select
                id="kiosk-language-select"
                name="language"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as SupportedLanguage);
                  if (error) setError(null);
                }}
                className="w-full px-3.5 py-2.5 bg-white border border-[#B0D5EC] rounded-md text-slate-800 text-base appearance-none cursor-pointer transition-all duration-200 ease-out focus:outline-none focus:border-[#00A3FF] focus:ring-0 focus:shadow-input-focus pr-10 font-medium"
                disabled={isLoading}
              >
                <option value="en">English</option>
                <option value="es">Español</option>
                <option value="fr">Français</option>
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Inline Error Alert Box */}
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 text-xs font-semibold text-center flex items-center justify-center space-x-2 animate-shake">
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Punch Submission Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-6 bg-[#00A3FF] hover:bg-[#0092E6] active:bg-[#007FCC] text-white font-medium text-lg rounded-md shadow-xs transition-all duration-150 text-center flex items-center justify-center"
            >
              {isLoading ? (
                <Loader2 className="w-6 h-6 animate-spin text-white" />
              ) : (
                t('punch_button')
              )}
            </button>
          </div>

          {/* Change PIN Link */}
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => onOpenChangePin(badgeNumber)}
              className="text-[#00A3FF] hover:text-[#0082CC] text-sm hover:underline transition-colors"
            >
              {t('change_pin')}
            </button>
          </div>
        </form>
      </div>

      {/* Admin Portal Access Button (Positioned at top-right, visible on Manager PC/localhost, hidden on iPad/Network IP) */}
      {showAdminButton && (
        <button
          onClick={onOpenAdmin}
          className="fixed top-4 right-4 z-20 p-2.5 rounded-full bg-slate-700/60 hover:bg-slate-700 text-slate-300 hover:text-white transition-all shadow-md backdrop-blur-xs flex items-center space-x-2 text-xs font-medium"
          title={t('admin_portal')}
        >
          <ShieldCheck className="w-4 h-4 text-sky-400" />
          <span className="hidden sm:inline">{t('admin_portal')}</span>
        </button>
      )}
    </div>
  );
};
