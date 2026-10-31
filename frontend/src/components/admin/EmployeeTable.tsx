import React, { useState } from 'react';
import { Employee } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import {
  Search,
  Edit2,
  Trash2,
  KeyRound,
  CheckCircle,
  XCircle,
  Plus,
  Users,
} from 'lucide-react';

interface EmployeeTableProps {
  employees: Employee[];
  searchQuery: string;
  isDark?: boolean;
  lastNameOrder?: boolean;
  onSearchChange: (q: string) => void;
  onAddEmployee: () => void;
  onEditEmployee: (employee: Employee) => void;
  onDeleteEmployee: (id: number) => void;
  onResetPin: (employee: Employee) => void;
}

export const EmployeeTable: React.FC<EmployeeTableProps> = ({
  employees,
  searchQuery,
  isDark = false,
  lastNameOrder = false,
  onSearchChange,
  onAddEmployee,
  onEditEmployee,
  onDeleteEmployee,
  onResetPin,
}) => {
  const { t, language } = useLanguage();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const translateDept = (dept: string): string => {
    const map: Record<string, string> = {
      Production: t('dept_production'),
      Warehouse: t('dept_warehouse'),
      Sales: t('dept_sales'),
      Quality: t('dept_quality'),
      'Quality Control': t('dept_quality'),
      Maintenance: t('dept_maintenance'),
      Office: t('dept_office'),
      'Office & Admin': t('dept_office'),
      'Temporary Staff':
        language === 'es'
          ? 'Personal Temporal'
          : language === 'fr'
          ? 'Personnel Temporaire'
          : 'Temporary Staff',
    };
    return map[dept] || dept;
  };

  const translateRole = (roleName: string): string => {
    const map: Record<string, string> = {
      'Production Worker':
        language === 'es'
          ? 'Operario de Producción'
          : language === 'fr'
          ? 'Opérateur de Production'
          : 'Production Worker',
      Operator:
        language === 'es'
          ? 'Operador'
          : language === 'fr'
          ? 'Opérateur'
          : 'Operator',
      'Temporary Employee': t('temporary_employee'),
    };
    return map[roleName] || roleName;
  };

  const filteredEmployees = employees.filter((emp) => {
    if (statusFilter === 'ACTIVE' && !emp.isActive) return false;
    if (statusFilter === 'INACTIVE' && emp.isActive) return false;
    return true;
  });

  return (
    <div
      className={`rounded-2xl shadow-sm border overflow-hidden transition-colors ${
        isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
      }`}
    >
      {/* Table Toolbar */}
      <div
        className={`p-5 sm:p-6 border-b flex flex-col sm:flex-row gap-4 items-center justify-between ${
          isDark ? 'border-slate-700' : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        {/* Search Bar */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('search_employees')}
            className={`w-full pl-10 pr-4 py-2 rounded-lg text-sm transition-all focus:outline-none focus:ring-2 focus:ring-sky-500 ${
              isDark
                ? 'bg-slate-700 border border-slate-600 text-white placeholder:text-slate-400'
                : 'bg-white border border-slate-300 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium'
            }`}
          />
        </div>

        {/* Filter & Add Button */}
        <div className="flex items-center space-x-3 w-full sm:w-auto justify-between sm:justify-end">
          {/* Status Filter Buttons */}
          <div
            className={`inline-flex p-1 rounded-lg text-xs font-semibold border ${
              isDark ? 'bg-slate-700/60 border-slate-600 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1 rounded-md transition-all ${
                statusFilter === 'ALL'
                  ? isDark
                    ? 'bg-slate-800 text-white font-bold shadow-xs'
                    : 'bg-white shadow-xs text-slate-900 font-bold'
                  : isDark
                  ? 'hover:text-sky-400'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('all_filter')} ({employees.length})
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1 rounded-md transition-all ${
                statusFilter === 'ACTIVE'
                  ? isDark
                    ? 'bg-slate-800 text-emerald-400 font-bold shadow-xs'
                    : 'bg-white shadow-xs text-emerald-700 font-bold'
                  : isDark
                  ? 'hover:text-emerald-500'
                  : 'text-slate-600 hover:text-emerald-700'
              }`}
            >
              {t('active')}
            </button>
            <button
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-3 py-1 rounded-md transition-all ${
                statusFilter === 'INACTIVE'
                  ? isDark
                    ? 'bg-slate-800 text-slate-200 font-bold shadow-xs'
                    : 'bg-white shadow-xs text-slate-800 font-bold'
                  : isDark
                  ? 'hover:text-slate-300'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('inactive')}
            </button>
          </div>

          <button
            onClick={onAddEmployee}
            className="flex items-center space-x-2 px-4 py-2 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-sm font-bold rounded-lg shadow-sm transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_employee')}</span>
          </button>
        </div>
      </div>

      {/* Table Content */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead
            className={`font-bold uppercase tracking-wider text-[11px] border-b ${
              isDark
                ? 'bg-slate-900/50 text-slate-300 border-slate-700'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            <tr>
              <th className="py-3.5 px-6">{t('employee')}</th>
              <th className="py-3.5 px-6">{t('badge_number')}</th>
              <th className="py-3.5 px-6">{t('department')}</th>
              <th className="py-3.5 px-6">{t('role')}</th>
              <th className="py-3.5 px-6">{t('status')}</th>
              <th className="py-3.5 px-6 text-right">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center">
                  <Users className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                  <p className={`text-base font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{t('no_employees_found')}</p>
                </td>
              </tr>
            ) : (
              filteredEmployees.map((emp) => (
                <tr
                  key={emp.id}
                  className={`transition-colors ${
                    isDark ? 'hover:bg-slate-700/40' : 'hover:bg-slate-50'
                  }`}
                >
                  {/* Name & Avatar */}
                  <td className="py-4 px-6">
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center justify-center flex-shrink-0 border border-sky-200/60 dark:border-transparent">
                        {emp.firstName.charAt(0)}
                        {emp.lastName.charAt(0)}
                      </div>
                      <div>
                        <div className={`font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                          {lastNameOrder ? `${emp.lastName} ${emp.firstName}` : `${emp.firstName} ${emp.lastName}`}
                        </div>
                        <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500 font-semibold'}`}>ID #{emp.id}</div>
                      </div>
                    </div>
                  </td>

                  {/* Badge Number */}
                  <td className="py-4 px-6 font-mono text-xs">
                    <span
                      className={`px-2.5 py-1 rounded-md font-bold border ${
                        isDark
                          ? 'bg-slate-700 border-slate-600 text-slate-200'
                          : 'bg-slate-100 border-slate-300 text-slate-800 shadow-2xs'
                      }`}
                    >
                      {emp.badgeNumber}
                    </span>
                  </td>

                  {/* Department */}
                  <td className={`py-4 px-6 font-semibold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>
                    {translateDept(emp.department)}
                  </td>

                  {/* Role */}
                  <td className={`py-4 px-6 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {translateRole(emp.role)}
                  </td>

                  {/* Status */}
                  <td className="py-4 px-6">
                    {emp.isActive ? (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-2xs">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('active')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 shadow-2xs">
                        <XCircle className="w-3.5 h-3.5 text-slate-500" />
                        <span>{t('inactive')}</span>
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-4 px-6 text-right">
                    <div className="flex items-center justify-end space-x-2">
                      <button
                        onClick={() => onResetPin(emp)}
                        title={t('reset_pin')}
                        className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-md transition-colors border border-transparent hover:border-amber-200"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onEditEmployee(emp)}
                        title={t('edit_employee')}
                        className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-md transition-colors border border-transparent hover:border-sky-200"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteEmployee(emp.id)}
                        title={t('delete')}
                        className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors border border-transparent hover:border-rose-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
