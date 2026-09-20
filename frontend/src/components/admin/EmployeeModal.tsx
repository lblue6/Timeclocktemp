import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Employee, CreateEmployeeInput, UpdateEmployeeInput } from '../../types';
import { api } from '../../services/api';
import { X, Loader2, UserPlus, UserCheck } from 'lucide-react';

interface EmployeeModalProps {
  employee?: Employee | null;
  onSuccess: (message: string) => void;
  onClose: () => void;
}

export const EmployeeModal: React.FC<EmployeeModalProps> = ({
  employee,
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-lg mx-auto relative animate-success my-8 border border-slate-200">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 border border-sky-200/80 flex items-center justify-center">
            {isEditing ? <UserCheck className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-xl font-bold text-slate-900">
              {isEditing ? t('edit_employee') : t('add_employee')}
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              {isEditing
                ? `Update profile and badge settings for ID #${employee?.id}`
                : 'Register a new employee into the time clock system'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* First Name */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('first_name')} *
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none"
                placeholder="e.g. John"
                required
              />
            </div>

            {/* Last Name */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('last_name')} *
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none"
                placeholder="e.g. Doe"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Badge Number */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('badge_number')} *
              </label>
              <input
                type="text"
                value={badgeNumber}
                onChange={(e) => setBadgeNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-bold focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none font-mono"
                placeholder="e.g. 1001"
                required
              />
            </div>

            {/* PIN Number */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('pin_number')} {isEditing ? '(Leave blank to keep)' : '*'}
              </label>
              <input
                type="password"
                maxLength={10}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none"
                placeholder={isEditing ? '•••• (Unchanged)' : 'Min. 4 digits'}
                required={!isEditing}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Department */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('department')}
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none"
              >
                <option value="Production">Production</option>
                <option value="Warehouse">Warehouse</option>
                <option value="Sales">Sales</option>
                <option value="Quality">Quality Control</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Office">Office & Admin</option>
              </select>
            </div>

            {/* Role */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                {t('role')}
              </label>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-sm font-medium focus:ring-2 focus:ring-sky-500 focus:border-sky-500 shadow-2xs focus:outline-none"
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
                className="w-4 h-4 text-sky-600 border-slate-300 rounded focus:ring-sky-500"
              />
              <span className="text-sm font-bold text-slate-800">
                {t('active')} ({t('status')})
              </span>
            </label>
            <p className="text-xs text-slate-500 font-medium mt-1 pl-7">
              Inactive employees cannot punch into the time clock terminal.
            </p>
          </div>

          <div className="pt-5 flex items-center justify-end space-x-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg shadow-2xs transition-colors"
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
