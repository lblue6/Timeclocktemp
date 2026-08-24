import React, { useState } from 'react';
import { api } from '../../services/api';
import { ShieldAlert, Tablet, Laptop, Key, Loader2 } from 'lucide-react';
import { DeviceRole } from '../../types';

interface DevicePairingScreenProps {
  onPairedSuccess: () => void;
}

export const DevicePairingScreen: React.FC<DevicePairingScreenProps> = ({ onPairedSuccess }) => {
  const [pairingCode, setPairingCode] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceRole, setDeviceRole] = useState<DeviceRole>('KIOSK');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handlePairing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!pairingCode.trim()) {
      setError('Please enter the Device Pairing Code.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await api.registerDevice(
        pairingCode.trim(),
        deviceName.trim() || (deviceRole === 'ADMIN' ? 'Admin PC Workstation' : 'Factory Tablet Terminal'),
        deviceRole
      );

      // Save persistent device identifier in browser storage
      localStorage.setItem('timeclock_device_id', response.data.deviceId);
      onPairedSuccess();
    } catch (err: any) {
      setError(err.message || 'Invalid Pairing Code.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#2A2E35] flex items-center justify-center p-4 selection:bg-[#00A3FF] selection:text-white">
      <div className="bg-white rounded-2xl shadow-2xl p-8 sm:p-12 w-full max-w-md mx-auto text-slate-800 animate-success">
        {/* Security Shield Icon */}
        <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-6 shadow-xs">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <h2 className="text-2xl font-bold text-center text-slate-800 tracking-tight mb-2">
          Device Authorization Required
        </h2>
        <p className="text-xs text-slate-500 text-center mb-8 leading-relaxed max-w-xs mx-auto">
          This Time Clock system requires hardware pairing. Enter the Pairing Key provided by your system administrator.
        </p>

        {error && (
          <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        <form onSubmit={handlePairing} className="space-y-5">
          {/* Device Role Selection */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Device Role / Purpose
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeviceRole('KIOSK')}
                className={`p-3.5 rounded-xl border text-center flex flex-col items-center justify-center space-y-1.5 transition-all ${
                  deviceRole === 'KIOSK'
                    ? 'border-sky-500 bg-sky-50 text-sky-700 font-bold shadow-xs'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <Tablet className="w-5 h-5" />
                <span className="text-xs">Tablet / Terminal</span>
              </button>

              <button
                type="button"
                onClick={() => setDeviceRole('ADMIN')}
                className={`p-3.5 rounded-xl border text-center flex flex-col items-center justify-center space-y-1.5 transition-all ${
                  deviceRole === 'ADMIN'
                    ? 'border-sky-500 bg-sky-50 text-sky-700 font-bold shadow-xs'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                }`}
              >
                <Laptop className="w-5 h-5" />
                <span className="text-xs">Manager PC</span>
              </button>
            </div>
          </div>

          {/* Friendly Device Name */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Device Name (Optional)
            </label>
            <input
              type="text"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder={deviceRole === 'ADMIN' ? 'e.g. Office Manager PC' : 'e.g. Warehouse Floor Tablet'}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:ring-2 focus:ring-sky-500 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Pairing Code */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Pairing Key *
            </label>
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
                placeholder="e.g. SURESTAFF-2026"
                className="w-full px-3.5 py-2.5 pl-10 bg-slate-50 border border-slate-200 rounded-lg font-mono text-sm font-bold tracking-wider text-slate-800 focus:ring-2 focus:ring-sky-500 focus:bg-white focus:outline-none"
                required
              />
              <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            </div>
            <p className="text-[11px] text-slate-400 mt-1 pl-1">
              Default Key: <span className="font-mono font-semibold text-slate-600">SURESTAFF-2026</span>
            </p>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-6 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center justify-center space-x-2"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <span>Authorize & Pair This Device</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
