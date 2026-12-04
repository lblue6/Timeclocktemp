import React, { useEffect, useState } from 'react';
import { AdminRole, AdminUserPublic, Branch, BranchType } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import {
  Building2,
  Plus,
  Trash2,
  X,
  Loader2,
  MapPin,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';

interface BranchManagementModalProps {
  branches: Branch[];
  isDark?: boolean;
  onChanged: (message: string) => void;
  onClose: () => void;
}

/**
 * Corporate HQ modal for managing SURESTAFF branches/onsite locations and
 * Role-Based Access Control (RBAC) Branch Manager accounts.
 */
export const BranchManagementModal: React.FC<BranchManagementModalProps> = ({
  branches,
  isDark = false,
  onChanged,
  onClose,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'branches' | 'managers'>('branches');

  // Branch form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<BranchType>('BRANCH');
  const [city, setCity] = useState('');
  const [state, setState] = useState('IL');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Admin Users / Branch Managers state
  const [adminUsers, setAdminUsers] = useState<AdminUserPublic[]>([]);
  const [loadingManagers, setLoadingManagers] = useState(false);
  const [mgrUsername, setMgrUsername] = useState('');
  const [mgrDisplayName, setMgrDisplayName] = useState('');
  const [mgrPin, setMgrPin] = useState('');
  const [mgrRole, setMgrRole] = useState<AdminRole>('BRANCH_MANAGER');
  const [mgrBranchId, setMgrBranchId] = useState<string>('');

  const loadAdminUsers = async () => {
    setLoadingManagers(true);
    try {
      const res = await api.getAdminUsers();
      setAdminUsers(res.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load admin users.');
    } finally {
      setLoadingManagers(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'managers') {
      void loadAdminUsers();
    }
  }, [activeTab]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code.trim() || !name.trim()) {
      setError('Branch code and name are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.createBranch({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        type,
        city: city.trim() || undefined,
        state: state.trim().toUpperCase() || 'IL',
      });
      setCode('');
      setName('');
      setCity('');
      setType('BRANCH');
      onChanged(`Branch "${name.trim()}" created successfully.`);
    } catch (err: any) {
      setError(err.message || 'Failed to create branch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleBranchActive = async (branch: Branch) => {
    try {
      await api.updateBranch(branch.id, { isActive: !branch.isActive });
      onChanged(`Branch "${branch.name}" ${branch.isActive ? 'deactivated' : 'activated'}.`);
    } catch (err: any) {
      setError(err.message || 'Failed to update branch.');
    }
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (!window.confirm(`Delete branch "${branch.code} — ${branch.name}"? Existing timecards will be preserved.`)) {
      return;
    }
    try {
      await api.deleteBranch(branch.id);
      onChanged(`Branch "${branch.name}" removed.`);
    } catch (err: any) {
      setError(err.message || 'Failed to delete branch.');
    }
  };

  const handleCreateManager = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!mgrUsername.trim() || !mgrDisplayName.trim() || mgrPin.trim().length < 4) {
      setError('Username, display name, and a 4+ digit PIN are required.');
      return;
    }
    if (mgrRole === 'BRANCH_MANAGER' && !mgrBranchId) {
      setError('Please select a branch for this Branch Manager.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.createAdminUser({
        username: mgrUsername.trim().toLowerCase(),
        displayName: mgrDisplayName.trim(),
        pin: mgrPin.trim(),
        role: mgrRole,
        branchId: mgrRole === 'BRANCH_MANAGER' ? parseInt(mgrBranchId, 10) : null,
      });
      setMgrUsername('');
      setMgrDisplayName('');
      setMgrPin('');
      setMgrBranchId('');
      await loadAdminUsers();
      onChanged(`Admin account "${mgrDisplayName.trim()}" created.`);
    } catch (err: any) {
      setError(err.message || 'Failed to create admin user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleManagerActive = async (user: AdminUserPublic) => {
    setError(null);
    try {
      await api.updateAdminUser(user.id, { isActive: !user.isActive });
      await loadAdminUsers();
      onChanged(`Account "${user.displayName}" ${user.isActive ? 'deactivated' : 'activated'}.`);
    } catch (err: any) {
      setError(err.message || 'Failed to update admin user.');
    }
  };

  const handleDeleteManager = async (user: AdminUserPublic) => {
    setError(null);
    if (!window.confirm(`Remove admin user "${user.displayName}" (${user.username})?`)) return;
    try {
      await api.deleteAdminUser(user.id);
      await loadAdminUsers();
      onChanged(`Admin user "${user.displayName}" removed.`);
    } catch (err: any) {
      setError(err.message || 'Failed to delete admin user.');
    }
  };

  const inputClass = `w-full px-3 py-2 rounded-lg text-xs font-semibold border focus:outline-none focus:ring-2 focus:ring-[#B50141] dark:focus:ring-[#E90152] ${
    isDark
      ? 'bg-[#24292E] border-[#2E343B] text-white placeholder-neutral-500'
      : 'bg-white border-neutral-300 text-neutral-900 placeholder-neutral-400 shadow-2xs'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className={`rounded-2xl shadow-2xl p-6 sm:p-7 w-full max-w-2xl mx-auto relative my-8 border transition-colors ${
          isDark ? 'bg-[#1D2124] border-[#2E343B] text-white' : 'bg-white border-neutral-200 text-neutral-900'
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-5 right-5 p-1.5 rounded-full transition-colors ${
            isDark ? 'text-neutral-400 hover:text-white hover:bg-[#2E343B]' : 'text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100'
          }`}
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] border border-[#B50141]/30 dark:border-[#E90152]/40 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold">{t('manage_branches')} & RBAC</h3>
            <p className={`text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              SURESTAFF, LLC — Regional Branches, Onsite Programs & Branch Managers
            </p>
          </div>
        </div>

        {/* Sub-tabs: Branches | Branch Managers */}
        <div className={`flex space-x-2 p-1 rounded-xl border mb-5 ${isDark ? 'bg-[#14171A] border-[#2E343B]' : 'bg-[#F1F1F1] border-neutral-200'}`}>
          <button
            type="button"
            onClick={() => {
              setActiveTab('branches');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
              activeTab === 'branches'
                ? 'bg-[#B50141] text-white shadow-xs'
                : isDark
                ? 'text-neutral-400 hover:text-white'
                : 'text-neutral-600 hover:text-black'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>{t('branches')} ({branches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('managers');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
              activeTab === 'managers'
                ? 'bg-[#B50141] text-white shadow-xs'
                : isDark
                ? 'text-neutral-400 hover:text-white'
                : 'text-neutral-600 hover:text-black'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Branch Managers & Admins</span>
          </button>
        </div>

        {error && (
          <div
            className={`mb-4 p-3 rounded-lg border text-xs font-semibold ${
              isDark ? 'bg-red-950/40 border-red-800/70 text-red-300' : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {error}
          </div>
        )}

        {activeTab === 'branches' ? (
          <>
            {/* Add New Branch Form */}
            <form
              onSubmit={handleCreateBranch}
              className={`p-4 rounded-xl border mb-5 space-y-3 ${
                isDark ? 'bg-[#14171A] border-[#2E343B]' : 'bg-[#F8F8F9] border-neutral-200'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    {t('branch_code')} *
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. JOL-01"
                    className={`${inputClass} font-mono uppercase`}
                    required
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    {t('branch_name')} *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Joliet"
                    className={inputClass}
                    required
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    {t('branch_type')}
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as BranchType)}
                    className={inputClass}
                  >
                    <option value="BRANCH">Branch</option>
                    <option value="ONSITE">Onsite Program</option>
                    <option value="HQ">Corporate HQ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City (e.g. Blue Island)"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    maxLength={2}
                    value={state}
                    onChange={(e) => setState(e.target.value.toUpperCase())}
                    placeholder="IL"
                    className={`${inputClass} uppercase text-center`}
                  />
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2 px-3 bg-[#B50141] hover:bg-[#E90152] text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center space-x-1.5"
                  >
                    {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{t('add_branch')}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Existing Branches List */}
            <div className="max-h-72 overflow-y-auto divide-y divide-neutral-200 dark:divide-[#2E343B] border rounded-xl border-neutral-200 dark:border-[#2E343B]">
              {branches.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">No branches configured yet.</div>
              ) : (
                branches.map((branch) => (
                  <div
                    key={branch.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 ${
                      isDark ? 'hover:bg-[#24292E]' : 'hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold border shrink-0 ${
                          branch.type === 'HQ'
                            ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                            : branch.type === 'ONSITE'
                            ? 'bg-[#2E799E]/10 dark:bg-[#2E799E]/20 text-[#2E799E] dark:text-[#4BA3CC] border-[#2E799E]/30'
                            : 'bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] border-[#B50141]/30'
                        }`}
                      >
                        {branch.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{branch.name}</div>
                        <div className={`text-[11px] flex items-center space-x-1 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>
                            {[branch.city, branch.state].filter(Boolean).join(', ') || 'Illinois'} · {branch.type}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleBranchActive(branch)}
                        className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                          branch.isActive
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : 'bg-neutral-100 dark:bg-[#24292E] text-neutral-500 border-neutral-300 dark:border-[#2E343B]'
                        }`}
                      >
                        {branch.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        <span>{branch.isActive ? t('active') : t('inactive')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBranch(branch)}
                        className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                        title={t('delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            {/* Add Admin User / Branch Manager Form */}
            <form
              onSubmit={handleCreateManager}
              className={`p-4 rounded-xl border mb-5 space-y-3 ${
                isDark ? 'bg-[#14171A] border-[#2E343B]' : 'bg-[#F8F8F9] border-neutral-200'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    Username *
                  </label>
                  <input
                    type="text"
                    value={mgrUsername}
                    onChange={(e) => setMgrUsername(e.target.value.toLowerCase())}
                    placeholder="e.g. joliet_mgr"
                    className={`${inputClass} font-mono`}
                    required
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    value={mgrDisplayName}
                    onChange={(e) => setMgrDisplayName(e.target.value)}
                    placeholder="e.g. Joliet Branch Manager"
                    className={inputClass}
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1 text-neutral-500">
                    PIN *
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={10}
                    value={mgrPin}
                    onChange={(e) => setMgrPin(e.target.value)}
                    placeholder="4+ digits"
                    className={`${inputClass} font-mono`}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <select
                    value={mgrRole}
                    onChange={(e) => setMgrRole(e.target.value as AdminRole)}
                    className={inputClass}
                  >
                    <option value="BRANCH_MANAGER">Branch Manager (Scoped)</option>
                    <option value="CORPORATE_ADMIN">Corporate HQ (All Branches)</option>
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={mgrBranchId}
                    disabled={mgrRole === 'CORPORATE_ADMIN'}
                    onChange={(e) => setMgrBranchId(e.target.value)}
                    className={`${inputClass} ${mgrRole === 'CORPORATE_ADMIN' ? 'opacity-50' : ''}`}
                  >
                    <option value="">
                      {mgrRole === 'CORPORATE_ADMIN' ? 'All Branches (HQ)' : 'Select Branch...'}
                    </option>
                    {branches
                      .filter((b) => b.isActive)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2 px-3 bg-[#B50141] hover:bg-[#E90152] text-white text-xs font-bold rounded-lg shadow-xs transition-colors flex items-center justify-center space-x-1.5"
                  >
                    {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                    <span>Add Manager</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Existing Admin Users List */}
            <div className="max-h-72 overflow-y-auto divide-y divide-neutral-200 dark:divide-[#2E343B] border rounded-xl border-neutral-200 dark:border-[#2E343B]">
              {loadingManagers ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#B50141]" />
                </div>
              ) : adminUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">No admin accounts found.</div>
              ) : (
                adminUsers.map((user) => (
                  <div
                    key={user.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 ${
                      isDark ? 'hover:bg-[#24292E]' : 'hover:bg-neutral-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold truncate">{user.displayName}</span>
                        <span className="text-[10px] font-mono text-neutral-500">@{user.username}</span>
                      </div>
                      <div className="mt-0.5 flex items-center space-x-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            user.role === 'CORPORATE_ADMIN'
                              ? 'bg-[#B50141]/10 text-[#B50141] dark:text-[#E90152] border-[#B50141]/30'
                              : 'bg-[#2E799E]/10 text-[#2E799E] dark:text-[#4BA3CC] border-[#2E799E]/30'
                          }`}
                        >
                          {user.role === 'CORPORATE_ADMIN'
                            ? 'Corporate HQ (All Branches)'
                            : `Branch Manager · ${user.branchCode || ''} ${user.branchName || ''}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleManagerActive(user)}
                        className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                          user.isActive
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : 'bg-neutral-100 dark:bg-[#24292E] text-neutral-500 border-neutral-300 dark:border-[#2E343B]'
                        }`}
                      >
                        {user.isActive ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        <span>{user.isActive ? t('active') : t('inactive')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteManager(user)}
                        className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors"
                        title={t('delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
