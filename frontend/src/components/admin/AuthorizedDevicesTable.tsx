import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { AuthorizedDevice } from '../../types';
import { api } from '../../services/api';
import {
  ShieldCheck,
  ShieldAlert,
  Tablet,
  Laptop,
  Trash2,
  Key,
  RefreshCw,
  Info,
  Loader2,
  Lock,
  Unlock,
} from 'lucide-react';

interface AuthorizedDevicesTableProps {
  devices: AuthorizedDevice[];
  isAuthRequired: boolean;
  isRegistrationLocked?: boolean;
  pairingCode: string;
  isLoading: boolean;
  isDark?: boolean;
  onRefresh: () => void;
  onShowToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AuthorizedDevicesTable: React.FC<AuthorizedDevicesTableProps> = ({
  devices,
  isAuthRequired,
  isRegistrationLocked = false,
  pairingCode,
  isLoading,
  isDark = false,
  onRefresh,
  onShowToast,
}) => {
  const { t } = useLanguage();
  const [requireAuth, setRequireAuth] = useState(isAuthRequired);
  const [lockRegistration, setLockRegistration] = useState(isRegistrationLocked);
  const [code, setCode] = useState(pairingCode);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);

  React.useEffect(() => {
    setRequireAuth(isAuthRequired);
  }, [isAuthRequired]);

  React.useEffect(() => {
    setLockRegistration(isRegistrationLocked);
  }, [isRegistrationLocked]);

  React.useEffect(() => {
    setCode(pairingCode);
  }, [pairingCode]);

  const handleToggleEnforcement = async (newValue: boolean) => {
    setRequireAuth(newValue);
    setIsUpdatingSettings(true);
    try {
      await api.updateDeviceSettings(newValue, code, lockRegistration);
      onShowToast(
        newValue
          ? 'Device Authorization is now ENFORCED. Only paired devices can access.'
          : 'Device Authorization is now DISABLED (Open / Dev mode).',
        'success'
      );
      onRefresh();
    } catch (err: any) {
      setRequireAuth(!newValue);
      onShowToast(err.message || 'Failed to update device security settings.', 'error');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleToggleRegistrationLock = async (newValue: boolean) => {
    setLockRegistration(newValue);
    setIsUpdatingSettings(true);
    try {
      await api.updateDeviceSettings(requireAuth, code, newValue);
      onShowToast(
        newValue
          ? 'New device registration is now LOCKED. Unauthorized devices will see the Restricted Access screen.'
          : 'New device registration is now OPEN. New devices can pair using the pairing key.',
        'success'
      );
      onRefresh();
    } catch (err: any) {
      setLockRegistration(!newValue);
      onShowToast(err.message || 'Failed to update registration lock setting.', 'error');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleUpdatePairingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;

    setIsUpdatingSettings(true);
    try {
      await api.updateDeviceSettings(requireAuth, code.trim(), lockRegistration);
      onShowToast('Master Device Pairing Key updated successfully.', 'success');
      onRefresh();
    } catch (err: any) {
      onShowToast(err.message || 'Failed to update pairing key.', 'error');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleRevokeDevice = async (id: number, name: string) => {
    if (!window.confirm(`Are you sure you want to revoke authorization for "${name}"?`)) return;

    try {
      await api.revokeDevice(id);
      onShowToast(`Device "${name}" authorization revoked.`, 'success');
      onRefresh();
    } catch (err: any) {
      onShowToast(err.message || 'Failed to revoke device.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Security Banner & Controls */}
      <div
        className={`p-6 rounded-2xl shadow-xs border transition-colors ${
          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Status & Toggle */}
          <div className="flex items-start space-x-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${
                requireAuth
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/40'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/40'
              }`}
            >
              {requireAuth ? <ShieldCheck className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center space-x-3">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Device Hardware Security Lock
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                    requireAuth
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {requireAuth ? 'Enforced (Locked)' : 'Open (Dev Mode)'}
                </span>
              </div>
              <p className={`text-xs mt-1 max-w-xl ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
                When enabled, only authorized devices (e.g. the factory Tablet and manager PC) can open this app. Personal employee phones and unauthorized visitors will be blocked.
              </p>
            </div>
          </div>

          {/* Toggle Button */}
          <div className="flex items-center space-x-3">
            <button
              type="button"
              disabled={isUpdatingSettings}
              onClick={() => handleToggleEnforcement(!requireAuth)}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all flex items-center space-x-2 ${
                requireAuth
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {isUpdatingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>{requireAuth ? 'Disable Enforcement (Open Dev Mode)' : 'Enable Device Lock (Production)'}</span>
              )}
            </button>
          </div>
        </div>

        {/* Pairing Key Form */}
        <div
          className={`mt-6 pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'border-slate-700' : 'border-slate-200'
          }`}
        >
          <div className={`flex items-center space-x-2 text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            <Key className="w-4 h-4 text-slate-500" />
            <span>Master Pairing Key for new devices:</span>
          </div>

          <form onSubmit={handleUpdatePairingCode} className="flex items-center space-x-2">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold focus:ring-2 focus:ring-sky-500 focus:outline-none ${
                isDark
                  ? 'bg-slate-700 border border-slate-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />
            <button
              type="submit"
              disabled={isUpdatingSettings || code === pairingCode}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-black dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-colors shadow-2xs"
            >
              Save Key
            </button>
          </form>
        </div>
      </div>

      {/* Authorized Devices Table */}
      <div
        className={`rounded-2xl shadow-sm border overflow-hidden transition-colors ${
          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
        }`}
      >
        <div
          className={`p-5 sm:p-6 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark ? 'border-slate-700' : 'border-slate-200 bg-slate-50/50'
          }`}
        >
          <div>
            <div className="flex items-center space-x-2.5">
              <h4 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Authorized Devices Roster ({devices.length})
              </h4>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  lockRegistration
                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                    : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                }`}
              >
                {lockRegistration ? 'Registration Locked' : 'Pairing Open'}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
              Devices paired to use this Time Clock instance.
            </p>
          </div>

          {/* Controls: Lock New Registrations Toggle + Refresh Button */}
          <div className="flex items-center space-x-3 self-end sm:self-auto">
            {/* Toggle Switch */}
            <div className="flex items-center space-x-2.5 bg-slate-100 dark:bg-slate-700/60 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 shadow-2xs">
              <span className={`text-xs font-bold flex items-center space-x-1.5 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                {lockRegistration ? (
                  <Lock className="w-3.5 h-3.5 text-rose-500" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-emerald-500" />
                )}
                <span>Lock Device Registrations</span>
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={lockRegistration}
                disabled={isUpdatingSettings}
                onClick={() => handleToggleRegistrationLock(!lockRegistration)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 ${
                  lockRegistration ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
                title={lockRegistration ? 'New registrations are LOCKED' : 'New registrations are OPEN'}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    lockRegistration ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className={`p-2 rounded-lg transition-colors ${
                isDark ? 'text-slate-400 hover:text-white hover:bg-slate-700' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200'
              }`}
              title="Refresh Devices"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Explanatory Banner Below Header - Direct Requirement from User */}
        <div
          className={`px-5 sm:px-6 py-3 border-b text-xs flex items-center space-x-2.5 transition-colors ${
            lockRegistration
              ? isDark
                ? 'bg-rose-950/30 border-slate-700 text-rose-300'
                : 'bg-rose-50/90 border-slate-200 text-rose-900'
              : isDark
                ? 'bg-slate-800/60 border-slate-700 text-slate-400'
                : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <Info className="w-4 h-4 flex-shrink-0" />
          <p className="leading-relaxed">
            {lockRegistration ? (
              <span>
                <strong>Device Registration Lock: (LOCKED)</strong> Further device pairing is blocked. New visitors cannot access the pairing key and will see the Restricted Access screen.
              </span>
            ) : (
              <span>
                <strong>Device Registration Lock:(OPEN)</strong> New devices can currently enter the pairing key to pair as a Tablet or Pc.
              </span>
            )}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead
              className={`font-bold uppercase tracking-wider text-[11px] border-b ${
                isDark
                  ? 'bg-slate-900/50 text-slate-400 border-slate-700'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <tr>
                <th className="py-3.5 px-6">{t('device_name')}</th>
                <th className="py-3.5 px-6">{t('role')}</th>
                <th className="py-3.5 px-6">{t('device_fingerprint')}</th>
                <th className="py-3.5 px-6">{t('last_seen')}</th>
                <th className="py-3.5 px-6 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    <Tablet className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                    <p className="text-base font-bold text-slate-700 dark:text-slate-300">No paired devices yet.</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                      When your client opens the app on their Tablet or PC for the first time and enters the Pairing Key, it will be listed here.
                    </p>
                  </td>
                </tr>
              ) : (
                devices.map((dev) => (
                  <tr
                    key={dev.id}
                    className={`transition-colors ${
                      isDark ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {/* Device Name & Icon */}
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {dev.deviceRole === 'ADMIN' ? <Laptop className="w-4 h-4" /> : <Tablet className="w-4 h-4" />}
                        </div>
                        <div>
                          <div className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                            {dev.deviceName}
                          </div>
                          <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500 font-medium'}`}>
                            {dev.ipAddress || 'LAN / Local Network'}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-4 px-6">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          dev.deviceRole === 'ADMIN'
                            ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                            : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                        }`}
                      >
                        {dev.deviceRole === 'ADMIN' ? 'Admin Workstation' : 'Kiosk Punch Terminal'}
                      </span>
                    </td>

                    {/* Token */}
                    <td className="py-4 px-6 font-mono text-xs">
                      <span
                        className={`px-2 py-1 rounded border font-semibold ${
                          isDark
                            ? 'bg-slate-700 border-slate-600 text-slate-300'
                            : 'bg-slate-100 border-slate-300 text-slate-700'
                        }`}
                      >
                        {dev.deviceId.substring(0, 16)}...
                      </span>
                    </td>

                    {/* Last Seen */}
                    <td className={`py-4 px-6 text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {new Date(dev.lastSeenAt).toLocaleString('en-US')}
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={() => handleRevokeDevice(dev.id, dev.deviceName)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                        title={t('revoke')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deployment & Handover Guide Box */}
      <div
        className={`border rounded-2xl p-5 text-xs flex items-start space-x-3.5 ${
          isDark
            ? 'bg-sky-950/40 border-sky-800/80 text-sky-200'
            : 'bg-sky-50 border-sky-200 text-sky-900'
        }`}
      >
        <Info className="w-5 h-5 text-sky-500 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Production Handover Guide (Client Tablet & PC):</p>
          <p className={isDark ? 'text-sky-300 leading-relaxed' : 'text-sky-800 leading-relaxed'}>
            When delivering this application to your client on their production devices, open the web app on their factory Tablet, enter pairing key <span className="font-mono font-bold">{pairingCode}</span> and name it <em>"Factory Tablet Terminal"</em>. Then enable the <strong>"Device Hardware Security Lock"</strong>. All unauthorized devices and personal employee phones will be immediately blocked from accessing the system.
          </p>
        </div>
      </div>
    </div>
  );
};
