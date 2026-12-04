import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, ShieldCheck, Info } from 'lucide-react';
import { MobileApi } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

/**
 * Standalone Change PIN & Security view opened directly from the Navigation Drawer.
 * Keeps PIN management completely separate from Personal Details.
 */
export const ChangePinView: React.FC = () => {
  const { t } = useLanguage();

  const [allowSelfPinChange, setAllowSelfPinChange] = useState<boolean | null>(null);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [verifyPin, setVerifyPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    MobileApi.getProfile()
      .then((data) => {
        if (mounted) {
          setAllowSelfPinChange(data.allowSelfPinChange);
        }
      })
      .catch(() => {
        if (mounted) {
          setAllowSelfPinChange(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingPin(true);
    try {
      const msg = await MobileApi.changePin(currentPin, newPin, verifyPin);
      setCurrentPin('');
      setNewPin('');
      setVerifyPin('');
      setFeedback({ type: 'success', text: msg });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update PIN.',
      });
    } finally {
      setSavingPin(false);
    }
  };

  if (allowSelfPinChange === null) {
    return (
      <div className="p-4 space-y-3 animate-pulse max-w-lg mx-auto">
        <div className="h-56 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4 max-w-lg mx-auto pb-8">
      {feedback && (
        <div
          className={`flex items-center gap-2 p-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-5 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-4 transition-colors">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] border border-[#B50141]/25 dark:border-[#E90152]/35 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">{t('changePin')}</h2>
            <p className="text-xs text-gray-500 dark:text-neutral-400 mt-0.5 leading-relaxed">
              {t('pinSecurityDesc')}
            </p>
          </div>
        </div>

        {allowSelfPinChange ? (
          <form onSubmit={(e) => void handleChangePin(e)} className="space-y-3">
            <div>
              <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
                Current PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="••••"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
                New PIN (min 4 digits)
              </label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="••••"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-gray-600 dark:text-neutral-400 mb-1">
                Confirm New PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="••••"
                value={verifyPin}
                onChange={(e) => setVerifyPin(e.target.value)}
                className="input-crimson w-full px-3 py-2.5 text-sm rounded-xl font-mono"
                required
              />
            </div>

            <button
              type="submit"
              disabled={savingPin}
              className="w-full py-2.5 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-semibold hover:bg-neutral-900 dark:hover:bg-[#d10149] disabled:opacity-60 transition"
            >
              {savingPin ? 'Updating...' : t('updatePin')}
            </button>

            <div className="flex items-start gap-2 p-3 rounded-xl bg-[#F4F5F7] dark:bg-[#16191C] border border-gray-200/80 dark:border-[#2E343B] text-[11px] text-gray-600 dark:text-neutral-400">
              <Info className="w-4 h-4 text-[#2E799E] dark:text-[#4BA3CC] shrink-0 mt-0.5" />
              <span>{t('pinSecurityNotice')}</span>
            </div>
          </form>
        ) : (
          <div className="p-4 rounded-xl bg-[#F4F5F7] dark:bg-[#16191C] border border-gray-200 dark:border-[#2E343B] text-xs text-gray-600 dark:text-neutral-400 text-center">
            Self-service PIN changes are currently disabled by your administrator. Please contact your branch supervisor.
          </div>
        )}
      </section>
    </div>
  );
};
