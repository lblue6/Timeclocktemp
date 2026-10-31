import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import { Loader2, Eye, EyeOff } from 'lucide-react';

interface ChangePinModalProps {
  initialBadge?: string;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export const ChangePinModal: React.FC<ChangePinModalProps> = ({
  initialBadge = '',
  onSuccess,
  onClose,
}) => {
  const { t } = useLanguage();
  const [badgeNumber, setBadgeNumber] = useState(initialBadge);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [verifyPin, setVerifyPin] = useState('');

  // Password visibility states
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showVerifyPin, setShowVerifyPin] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auto-dismiss error alert after 5 seconds
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(timer);
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!badgeNumber.trim() || !currentPin.trim() || !newPin.trim() || !verifyPin.trim()) {
      setError(t('fill_all_fields') || 'Please fill in all fields.');
      return;
    }

    if (newPin.trim().length < 4) {
      setError(t('pin_min_length'));
      return;
    }

    if (newPin !== verifyPin) {
      setError(t('pins_do_not_match'));
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await api.changePin(badgeNumber.trim(), currentPin.trim(), newPin.trim(), verifyPin.trim());
      onSuccess(response.message || t('pin_changed_success'));
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to change PIN.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-8 sm:p-10 w-full max-w-md mx-auto animate-success border border-slate-200">
        {/* Title matching Image 3 */}
        <h2 className="text-2xl font-bold text-slate-800 text-center mb-8">
          {t('change_pin')}
        </h2>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Badge Number */}
          <div>
            <label
              htmlFor="change-pin-badge"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              {t('badge_number')}
            </label>
            <input
              id="change-pin-badge"
              name="badgeNumber"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              autoFocus={!initialBadge}
              value={badgeNumber}
              onChange={(e) => setBadgeNumber(e.target.value)}
              className="kiosk-input"
              placeholder=""
              required
            />
          </div>

          {/* Current PIN */}
          <div>
            <label
              htmlFor="change-pin-current"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              {t('current_pin')}
            </label>
            <div className="relative">
              <input
                id="change-pin-current"
                name="currentPin"
                type={showCurrentPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="current-password"
                autoFocus={Boolean(initialBadge)}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                className="kiosk-input pr-11"
                placeholder=""
                maxLength={10}
                required
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showCurrentPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showCurrentPin}
                onClick={() => setShowCurrentPin(!showCurrentPin)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                title={showCurrentPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showCurrentPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* New PIN */}
          <div>
            <label
              htmlFor="change-pin-new"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              {t('new_pin')}
            </label>
            <div className="relative">
              <input
                id="change-pin-new"
                name="newPin"
                type={showNewPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="kiosk-input pr-11"
                placeholder=""
                maxLength={10}
                required
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showNewPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showNewPin}
                onClick={() => setShowNewPin(!showNewPin)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                title={showNewPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showNewPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Verify PIN */}
          <div>
            <label
              htmlFor="change-pin-verify"
              className="block text-sm font-semibold text-slate-700 mb-1.5"
            >
              {t('verify_pin')}
            </label>
            <div className="relative">
              <input
                id="change-pin-verify"
                name="verifyPin"
                type={showVerifyPin ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                value={verifyPin}
                onChange={(e) => setVerifyPin(e.target.value)}
                className="kiosk-input pr-11"
                placeholder=""
                maxLength={10}
                required
              />
              <button
                type="button"
                tabIndex={-1}
                aria-label={showVerifyPin ? 'Hide PIN' : 'Show PIN'}
                aria-pressed={showVerifyPin}
                onClick={() => setShowVerifyPin(!showVerifyPin)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 focus:outline-none transition-colors"
                title={showVerifyPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showVerifyPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Save Button matching Image 3 */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="kiosk-button"
            >
              {isSubmitting ? (
                <Loader2 className="w-6 h-6 animate-spin text-white" />
              ) : (
                t('save')
              )}
            </button>
          </div>

          {/* Cancel Link matching Image 3 */}
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={onClose}
              className="kiosk-link"
            >
              {t('cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
