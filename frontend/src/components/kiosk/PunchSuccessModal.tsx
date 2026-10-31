import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { PunchType } from '../../types';

interface PunchSuccessModalProps {
  formattedTime: string;
  employeeName?: string;
  punchType?: PunchType;
  shiftDuration?: string;
  durationSeconds?: number;
  onDismiss: () => void;
}

export const PunchSuccessModal: React.FC<PunchSuccessModalProps> = ({
  formattedTime,
  employeeName,
  punchType = 'IN',
  shiftDuration,
  durationSeconds = 4,
  onDismiss,
}) => {
  const { t } = useLanguage();
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    const startTime = Date.now();
    const totalMs = durationSeconds * 1000;

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remainingPct = Math.max(0, 100 - (elapsed / totalMs) * 100);
      setProgress(remainingPct);

      if (elapsed >= totalMs) {
        clearInterval(interval);
        onDismiss();
      }
    }, 40);

    return () => clearInterval(interval);
  }, [durationSeconds, onDismiss]);

  const isSignOut = punchType === 'OUT';

  return (
    <div
      onClick={onDismiss}
      className="min-h-screen bg-[#2A2E35] flex items-center justify-center p-4 cursor-pointer select-none"
    >
      {/* Standalone Success Card Matching Image 2 with absolutely nothing behind it */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-lg shadow-2xl p-10 sm:p-14 w-full max-w-md mx-auto text-center flex flex-col items-center justify-center animate-success relative overflow-hidden cursor-default"
      >
        {/* Subtle timer progress bar indicator at top */}
        <div className="absolute top-0 left-0 w-full h-1 bg-gray-100">
          <div
            className="h-full bg-[#99D75A] transition-all duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Large Green Circle with Checkmark matching Image 2 */}
        <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#DCEFBA] flex items-center justify-center mb-6 shadow-xs">
          <svg
            className="w-20 h-20 text-[#8BC943]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        {/* Sign In vs Sign Out Badge Tag */}
        <div className="mb-3">
          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
              isSignOut
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}
          >
            {isSignOut ? t('sign_out') : t('sign_in')}
          </span>
        </div>

        {/* Success message matching Image 2 */}
        <p className="text-xl sm:text-2xl font-medium text-slate-700 leading-relaxed max-w-xs mx-auto">
          {t('punch_success')}
          <span className="block mt-1 font-bold text-slate-900">{formattedTime}</span>
        </p>

        {/* Employee Name */}
        {employeeName && (
          <p className="text-sm font-semibold text-slate-700 mt-2">
            {employeeName}
          </p>
        )}

        {/* Shift Duration Info on Sign Out (e.g. 10.0 hrs worked) */}
        {isSignOut && shiftDuration && (
          <div className="mt-3 px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800">
            {t('hours_worked')}: <span className="text-sky-600 font-bold">{shiftDuration}</span>
          </div>
        )}

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 text-xs text-slate-500 hover:text-slate-800 font-medium transition-colors"
        >
          {t('close')}
        </button>
      </div>
    </div>
  );
};
