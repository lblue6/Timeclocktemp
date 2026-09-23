import React, { useState } from 'react';
import { AlertCircle, RefreshCw, Lock, ShieldCheck } from 'lucide-react';

interface DeviceAccessRestrictedScreenProps {
  onRetry: () => void;
  onOpenAdminLogin?: () => void;
}

/**
 * DeviceAccessRestrictedScreen Component
 * 
 * Displayed when device authorization is enforced and new device pairing is locked.
 * Matches the visual design of the restricted alert notice, centered on the screen,
 * replacing raw IP messages with app-appropriate security text.
 */
export const DeviceAccessRestrictedScreen: React.FC<DeviceAccessRestrictedScreenProps> = ({
  onRetry,
  onOpenAdminLogin,
}) => {
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await onRetry();
    } finally {
      setTimeout(() => setIsRetrying(false), 500);
    }
  };

  return (
    <div className="min-h-screen bg-[#2A2E35] flex items-center justify-center p-4 selection:bg-[#00A3FF] selection:text-white">
      <div className="w-full max-w-xl mx-auto">
        {/* Main Card Container */}
        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-200 animate-fadeIn">
          {/* Inner Pink/Red Alert Box - Matching Image 3 layout */}
          <div className="bg-red-50/90 border border-red-200/90 rounded-xl p-6 sm:p-7 flex items-start gap-4 shadow-2xs">
            {/* Red Circle Exclamation Icon */}
            <div className="flex-shrink-0 mt-0.5">
              <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs">
                <AlertCircle className="w-5 h-5 stroke-[2.5]" />
              </div>
            </div>

            {/* Alert Message Text */}
            <div className="space-y-2 text-slate-800">
              <p className="text-base sm:text-[17px] font-normal leading-relaxed text-slate-800">
                It looks like this device is not authorized to access this Time Clock system.
                Device registration is currently closed. If this is an authorized company terminal
                or workstation, please contact your administrator for help.
              </p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={handleRetry}
              disabled={isRetrying}
              className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-semibold transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              <span>Retry Connection</span>
            </button>

            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="text-slate-500 hover:text-sky-600 transition-colors inline-flex items-center space-x-1.5 font-medium py-1 px-2"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Administrator Access</span>
              </button>
            )}
          </div>
        </div>

        {/* Brand Subtitle Footer */}
        <p className="text-center text-xs text-slate-400 mt-4 font-medium flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Hardware Enforced Security • SureStaff Workforce Terminal</span>
        </p>
      </div>
    </div>
  );
};
