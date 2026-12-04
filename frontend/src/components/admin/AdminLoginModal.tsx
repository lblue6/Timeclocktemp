import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { AdminSession, AdminUserPublic } from '../../types';
import { api } from '../../services/api';
import {
  Lock,
  Loader2,
  X,
  Eye,
  EyeOff,
  ShieldCheck,
  Building2,
  UserCheck,
  ArrowRight,
} from 'lucide-react';

type AccessTier = 'CORPORATE_HQ' | 'BRANCH_MANAGER' | 'EMPLOYEE';

interface AdminLoginModalProps {
  onSuccess: (session: AdminSession) => void;
  onEnterEmployeeMode?: () => void;
  onClose: () => void;
}

/**
 * 3-Tier Access & Session Switcher Modal:
 * 1. Corporate HQ (CORPORATE_ADMIN): Full visibility across all SURESTAFF branches, settings & devices.
 * 2. Branch Manager (BRANCH_MANAGER): Scoped strictly to their assigned regional branch.
 * 3. Employee (KIOSK): Punch-only terminal mode with zero access to administrative or peer data.
 */
export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  onSuccess,
  onEnterEmployeeMode,
  onClose,
}) => {
  const { t } = useLanguage();
  const [selectedTier, setSelectedTier] = useState<AccessTier>('CORPORATE_HQ');
  const [adminUsers, setAdminUsers] = useState<AdminUserPublic[]>([]);
  const [selectedManagerUsername, setSelectedManagerUsername] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const branchManagers = adminUsers.filter((u) => u.role === 'BRANCH_MANAGER');
  const corporateAdmins = adminUsers.filter((u) => u.role === 'CORPORATE_ADMIN');

  // Load active RBAC accounts for branch manager selection
  useEffect(() => {
    let mounted = true;
    api
      .getAdminUsers()
      .then((res) => {
        if (mounted && Array.isArray(res.data)) {
          const active = res.data.filter((u) => u.isActive);
          setAdminUsers(active);
          const firstMgr = active.find((u) => u.role === 'BRANCH_MANAGER');
          if (firstMgr) {
            setSelectedManagerUsername(firstMgr.username);
          }
        }
      })
      .catch(() => {
        // Fallback cleanly if endpoint is unavailable
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-dismiss error alert after 5 seconds
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(timer);
  }, [error]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedTier === 'EMPLOYEE') {
      onEnterEmployeeMode?.();
      return;
    }

    if (!pin.trim()) {
      setError('Please enter your PIN.');
      return;
    }

    const targetUsername =
      selectedTier === 'CORPORATE_HQ'
        ? corporateAdmins[0]?.username || 'corporate'
        : selectedManagerUsername || undefined;

    setIsLoading(true);
    try {
      const res = await api.verifyAdmin(pin.trim(), targetUsername);
      const session: AdminSession = res.data?.session || {
        id: 0,
        username: 'corporate',
        displayName: 'Corporate HQ Admin (Itasca)',
        role: 'CORPORATE_ADMIN',
        branchId: null,
        branchCode: null,
        branchName: null,
      };
      onSuccess(session);
    } catch (err: any) {
      setError(err.message || 'Invalid PIN for selected role.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-7 w-full max-w-md mx-auto relative animate-success border border-slate-200">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-[#a00032] p-1.5 rounded-full hover:bg-[#a00032]/10 transition-colors"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="w-12 h-12 rounded-xl bg-black text-white border-2 border-[#a00032] shadow-sm flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6 text-white" />
        </div>

        <h3 className="text-xl font-bold text-slate-900 text-center mb-1">
          {t('admin_access')}
        </h3>
        <p className="text-xs text-slate-600 font-medium text-center mb-5">
          Select access level for this device session
        </p>

        {/* 3-Tier Access Level Hierarchy Cards */}
        <div className="grid grid-cols-3 gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setSelectedTier('CORPORATE_HQ');
              setError(null);
            }}
            className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-center space-y-1 transition-all ${
              selectedTier === 'CORPORATE_HQ'
                ? 'border-[#a00032] bg-[#a00032]/10 text-[#a00032] shadow-xs ring-1 ring-[#a00032]/30'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-tight">Corporate HQ</span>
            <span className="text-[9px] font-semibold opacity-75">All Branches</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedTier('BRANCH_MANAGER');
              setError(null);
            }}
            className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-center space-y-1 transition-all ${
              selectedTier === 'BRANCH_MANAGER'
                ? 'border-[#2E799E] bg-[#2E799E]/10 text-[#2E799E] shadow-xs ring-1 ring-[#2E799E]/30'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-tight">Branch Admin</span>
            <span className="text-[9px] font-semibold opacity-75">1 Branch Only</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedTier('EMPLOYEE');
              setError(null);
            }}
            className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-center space-y-1 transition-all ${
              selectedTier === 'EMPLOYEE'
                ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <UserCheck className="w-5 h-5" />
            <span className="text-[11px] font-extrabold leading-tight">Employee</span>
            <span className="text-[9px] font-semibold opacity-75">Punch Kiosk</span>
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {selectedTier === 'EMPLOYEE' ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <p className="text-xs font-bold text-slate-800">
                Employee Time Clock Terminal Mode
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Locks this screen to Badge + PIN Sign In / Sign Out only. No employee rosters, timecards, or corporate settings are visible.
              </p>
            </div>
          ) : (
            <>
              {/* Branch Manager Selector (only shown for Tier 2) */}
              {selectedTier === 'BRANCH_MANAGER' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Assigned Branch
                  </label>
                  <select
                    value={selectedManagerUsername}
                    onChange={(e) => setSelectedManagerUsername(e.target.value)}
                    aria-label="Select Branch Manager"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-xs font-bold focus:outline-none focus:border-[#2E799E] focus:bg-white cursor-pointer"
                  >
                    {branchManagers.length > 0 ? (
                      branchManagers.map((mgr) => (
                        <option key={mgr.id} value={mgr.username}>
                          {mgr.branchCode ? `${mgr.branchCode} — ` : ''}
                          {mgr.branchName || mgr.displayName} (@{mgr.username})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="blueisland">BI-01 — Blue Island (@blueisland)</option>
                        <option value="chicago">CHI-01 — Chicago (@chicago)</option>
                        <option value="berwyn">BER-01 — Berwyn (@berwyn)</option>
                      </>
                    )}
                  </select>
                </div>
              )}

              {/* PIN Input */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  {selectedTier === 'CORPORATE_HQ' ? 'Corporate HQ Admin PIN' : 'Branch Manager PIN'}
                </label>
                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoFocus
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••"
                    maxLength={10}
                    className="w-full px-4 py-3 bg-white border border-[#a00032] rounded-xl text-slate-900 text-center text-2xl tracking-widest pr-12 focus:outline-none focus:border-[#a00032] kiosk-input-shadow font-bold"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
                    title={showPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 px-6 bg-black hover:bg-neutral-900 active:bg-neutral-800 text-white font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center space-x-2"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-white" />
            ) : selectedTier === 'EMPLOYEE' ? (
              <>
                <span>Switch to Employee Terminal</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <span>{t('unlock')}</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
