import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Hash, AlertCircle, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { SupportedLanguage } from '../types';
import { InstallPromptBanner } from './InstallPromptBanner';

/**
 * Mobile-first Badge Number + PIN sign-in screen styled with the SureStaff
 * Black & Crimson palette, crimson focus ring inputs, and Light/Dark theme support.
 */
export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const { isDark, toggleTheme } = useTheme();

  const [badgeNumber, setBadgeNumber] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!badgeNumber.trim() || !pin.trim()) {
      setError('Please enter both your Badge Number and PIN.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(badgeNumber.trim(), pin.trim(), lang, keepSignedIn);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in. Please try again.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F4F5F7] dark:bg-[#101316] text-gray-900 dark:text-white transition-colors duration-200">
      <div className="min-h-[100dvh] flex flex-col justify-between px-5 py-6 pt-safe pb-safe max-w-md mx-auto">
        <div className="space-y-6">
          {/* Top Brand + Theme & Language Bar */}
          <div className="flex items-center justify-between pt-2">
            <div className="flex border border-black dark:border-[#2E343B] text-xs font-bold tracking-wider select-none">
              <span className="bg-white text-black px-2.5 py-1">SURE</span>
              <span className="bg-black text-white px-2.5 py-1 border-b-2 border-[#B50141] dark:border-[#E90152]">
                STAFF
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className={`w-8 h-8 rounded-full flex items-center justify-center border transition active:scale-95 ${
                  isDark
                    ? 'text-amber-400 bg-[#24292E] border-[#2E343B] hover:border-[#E90152]/60'
                    : 'text-neutral-700 bg-white border-neutral-300 hover:text-[#B50141] hover:border-[#B50141]/40'
                }`}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <div className="flex items-center gap-0.5 bg-white dark:bg-[#1D2124] border-[1.5px] border-[#B50141] dark:border-[#E90152] rounded-full p-0.5 shadow-sm">
                {(['en', 'es', 'fr'] as SupportedLanguage[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase transition ${
                      lang === code
                        ? 'bg-black dark:bg-[#E90152] text-white'
                        : 'text-gray-700 dark:text-neutral-300 hover:bg-gray-100 dark:hover:bg-[#24292E]'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hero TC Badge Logo */}
          <div className="text-center space-y-2 pt-3">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-black border-[3px] border-[#B50141] dark:border-[#E90152] flex items-center justify-center shadow-md select-none">
              <span className="text-white text-2xl font-extrabold tracking-tight">TC</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">{t('portalTitle')}</h1>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              Time Clock Temp · Secure Mobile Access
            </p>
          </div>

          {/* Login Form Card */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white dark:bg-[#1D2124] rounded-2xl p-5 shadow-sm border border-gray-200 dark:border-[#2E343B] space-y-4 transition-colors"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="badge-input"
                className="block text-xs font-semibold text-gray-700 dark:text-neutral-300 mb-1.5"
              >
                {t('badgeNumber')}
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 text-gray-400 dark:text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="badge-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="e.g. 005"
                  value={badgeNumber}
                  onChange={(e) => setBadgeNumber(e.target.value)}
                  className="input-crimson w-full pl-10 pr-4 py-3 text-base rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="pin-input"
                className="block text-xs font-semibold text-gray-700 dark:text-neutral-300 mb-1.5"
              >
                {t('pinCode')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 dark:text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  placeholder="••••"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="input-crimson w-full pl-10 pr-11 py-3 text-base rounded-xl font-mono tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 dark:hover:text-neutral-200"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-gray-600 dark:text-neutral-300 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={keepSignedIn}
                onChange={(e) => setKeepSignedIn(e.target.checked)}
                className="w-4 h-4 rounded accent-black dark:accent-[#E90152]"
              />
              <span>{t('keepSignedIn')}</span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 rounded-xl bg-black dark:bg-[#E90152] text-white text-sm font-semibold shadow-sm hover:bg-neutral-900 dark:hover:bg-[#d10149] active:scale-[0.99] disabled:opacity-60 transition"
            >
              {isSubmitting ? t('signingIn') : t('signIn')}
            </button>
          </form>
        </div>

        <div className="pt-6 space-y-3">
          <InstallPromptBanner />
          <p className="text-center text-[11px] text-gray-400 dark:text-neutral-500">
            Surestaff Workforce Portal · v2.0.0
          </p>
        </div>
      </div>
    </div>
  );
};
