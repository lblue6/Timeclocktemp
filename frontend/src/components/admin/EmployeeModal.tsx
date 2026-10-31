import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Employee, CreateEmployeeInput, UpdateEmployeeInput } from '../../types';
import { api } from '../../services/api';
import { X, Loader2, UserPlus, UserCheck } from 'lucide-react';

interface EmployeeModalProps {
  employee?: Employee | null;
  isDark?: boolean;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export const EmployeeModal: React.FC<EmployeeModalProps> = ({
  employee,
  isDark = false,
  onSuccess,
  onClose,
}) => {
  const { t } = useLanguage();
  const isEditing = Boolean(employee);

  const [firstName, setFirstName] = useState(employee?.firstName || '');
  const [lastName, setLastName] = useState(employee?.lastName || '');
  const [badgeNumber, setBadgeNumber] = useState(employee?.badgeNumber || '');
  const [pin, setPin] = useState('');
  const [department, setDepartment] = useState(employee?.department || 'Production');
  const [role, setRole] = useState(employee?.role || 'Operator');
  const [isActive, setIsActive] = useState<boolean>(employee ? employee.isActive : true);

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim() || !badgeNumber.trim()) {
      setError('First name, last name, and badge number are required.');
      return;
    }

    if (!isEditing && (!pin.trim() || pin.trim().length < 4)) {
      setError(t('pin_min_length'));
      return;
    }

    if (isEditing && pin.trim().length > 0 && pin.trim().length < 4) {
      setError(t('pin_min_length'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEditing && employee) {
        const updateData: UpdateEmployeeInput = {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          badgeNumber: badgeNumber.trim(),
          department: department.trim(),
          role: role.trim(),
          isActive,
        };

        if (pin.trim()) {
          updateData.pin = pin.trim();
        }

        await api.updateEmployee(employee.id, updateData);
        onSuccess(`Employee ${firstName} ${lastName} updated successfully.`);
      } else {
        const createData: CreateEmployeeInput = {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          badgeNumber: badgeNumber.trim(),
          pin: pin.trim(),
          department: department.trim(),
          role: role.trim(),
          isActive,
        };

        await api.createEmployee(createData);
        onSuccess(`Employee ${firstName} ${lastName} added successfully.`);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred while saving the employee.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const labelClass = `block text-xs font-bold uppercase tracking-wider mb-1.5 ${
    isDark ? 'text-slate-300' : 'text-slate-700'
  }`;

  const inputClass = `w-full px-3.5 py-2.5 rounded-lg text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 focus:outline-none ${
    isDark
      ? 'bg-slate-700 border border-slate-600 text-white placeholder-slate-400'
      : 'bg-white border border-slate-300 text-slate-900 shadow-2xs'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className={`rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-lg mx-auto relative animate-success my-8 transition-colors border ${
          isDark
            ? 'bg-slate-800 text-white border-slate-700'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
      >
        <button
          onClick={onClose}
          className={`absolute top-5 right-5 p-1.5 rounded-full transition-colors ${
            isDark
              ? 'text-slate-400 hover:text-white hover:bg-slate-700'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
          }`}
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-6">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              isDark
                ? 'bg-slate-700 text-sky-400'
                : 'bg-sky-50 text-sky-700 border border-sky-200/80'
            }`}
          >
            {isEditing ? <UserCheck className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div>
            <h3 className={`text-xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {isEditing ? t('edit_employee') : t('add_employee')}
            </h3>
            <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {isEditing
                ? `${t('edit_employee_subtitle')} #${employee?.id}`
                : t('add_employee_subtitle')}
            </p>
          </div>
        </div>

        {error && (
          <div
            className={`mb-5 p-3 rounded-lg border text-sm font-medium ${
              isDark
                ? 'bg-red-950/40 border-red-800/70 text-red-300'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* First Name */}
            <div>
              <label className={labelClass}>
                {t('first_name')} *
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={inputClass}
                placeholder="e.g. John"
                required
              />
            </div>

            {/* Last Name */}
            <div>
              <label className={labelClass}>
                {t('last_name')} *
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={inputClass}
                placeholder="e.g. Doe"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Badge Number */}
            <div>
              <label className={labelClass}>
                {t('badge_number')} *
              </label>
              <input
                type="text"
                value={badgeNumber}
                onChange={(e) => setBadgeNumber(e.target.value)}
                className={`${inputClass} font-bold font-mono`}
                placeholder="e.g. 1001"
                required
              />
            </div>

            {/* PIN Number */}
            <div>
              <label className={labelClass}>
                {t('pin_number')} {isEditing ? t('leave_blank_to_keep') : '*'}
              </label>
              <input
                type="password"
                maxLength={10}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className={inputClass}
                placeholder={isEditing ? t('pin_unchanged_placeholder') : t('new_pin_placeholder_dialog')}
                required={!isEditing}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Department */}
            <div>
              <label className={labelClass}>
                {t('department')}
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={inputClass}
              >
                <option value="Production">{t('dept_production')}</option>
                <option value="Warehouse">{t('dept_warehouse')}</option>
                <option value="Sales">{t('dept_sales')}</option>
                <option value="Quality">{t('dept_quality')}</option>
                <option value="Maintenance">{t('dept_maintenance')}</option>
                <option value="Office">{t('dept_office')}</option>
              </select>
            </div>

            {/* Role */}
            <div>
              <label className={labelClass}>
                {t('role')}
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className={inputClass}
                placeholder="e.g. Operator"
              />
            </div>
          </div>

          {/* Active Status Toggle */}
          <div className="pt-2">
            <label className="flex items-center space-x-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className={`w-4 h-4 text-sky-600 rounded focus:ring-sky-500 ${
                  isDark ? 'border-slate-600 bg-slate-700' : 'border-slate-300'
                }`}
              />
              <span className={`text-sm font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {t('active')} ({t('status')})
              </span>
            </label>
            <p className={`text-xs font-medium mt-1 pl-7 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {t('inactive_employee_hint')}
            </p>
          </div>

          <div
            className={`pt-5 flex items-center justify-end space-x-3 border-t ${
              isDark ? 'border-slate-700' : 'border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={onClose}
              className={`px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors ${
                isDark
                  ? 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                  : 'text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 shadow-2xs'
              }`}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 active:bg-sky-800 rounded-lg shadow-xs transition-colors flex items-center space-x-2"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <span>{isEditing ? t('save_changes') : t('create')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
