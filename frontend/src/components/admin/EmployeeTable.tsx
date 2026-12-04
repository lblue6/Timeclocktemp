import React, { useEffect, useMemo, useState } from 'react';
import { Branch, Employee } from '../../types';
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
  Building2,
  Factory,
  MapPin,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface EmployeeTableProps {
  employees: Employee[];
  branches?: Branch[];
  lockedBranchId?: number | null;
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
  branches = [],
  lockedBranchId = null,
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
  const [branchFilter, setBranchFilter] = useState<string>(lockedBranchId ? String(lockedBranchId) : 'ALL');

  useEffect(() => {
    if (lockedBranchId) {
      setBranchFilter(String(lockedBranchId));
    }
  }, [lockedBranchId]);
  const [companyFilter, setCompanyFilter] = useState<string>('ALL');
  const [industryFilter, setIndustryFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Unique sorted Client Companies present in the employee roster for quick filtering
  const clientCompanies = useMemo(() => {
    const unique = new Set<string>();
    employees.forEach((emp) => {
      const val = emp.department?.trim();
      if (val) unique.add(val);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  // Unique sorted Industries present in the employee roster for quick filtering
  const industries = useMemo(() => {
    const unique = new Set<string>();
    employees.forEach((emp) => {
      const val = emp.industry?.trim();
      if (val) unique.add(val);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [employees]);

  // Reset pagination to page 1 when filters or search query change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, branchFilter, companyFilter, industryFilter, pageSize]);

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
    if (branchFilter !== 'ALL' && String(emp.homeBranchId || '') !== branchFilter) return false;
    if (companyFilter !== 'ALL' && (emp.department?.trim() || '') !== companyFilter) return false;
    if (industryFilter !== 'ALL' && (emp.industry?.trim() || '') !== industryFilter) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEmployees = filteredEmployees.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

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
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {/* SURESTAFF Branch Filter */}
          {branches.length > 0 && (
            <div className="relative flex items-center">
              <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={branchFilter}
                disabled={Boolean(lockedBranchId)}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label={t('home_branch')}
                className={`pl-8 pr-7 py-1.5 rounded-lg text-xs font-semibold border transition-colors focus:outline-none focus:ring-2 focus:ring-[#B50141]/30 focus:border-[#B50141] ${
                  lockedBranchId ? 'opacity-75 cursor-not-allowed' : ''
                } ${
                  isDark
                    ? 'bg-slate-700 border-slate-600 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                }`}
              >
                <option value="ALL">
                  {t('all_branches')} ({branches.length})
                </option>
                {branches.map((branch) => (
                  <option key={branch.id} value={String(branch.id)}>
                    {branch.code} — {branch.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Client Company Filter */}
          {clientCompanies.length > 0 && (
            <div className="relative flex items-center">
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                aria-label={t('department')}
                className={`pl-8 pr-7 py-1.5 rounded-lg text-xs font-semibold border transition-colors focus:outline-none focus:ring-2 focus:ring-[#B50141]/30 focus:border-[#B50141] ${
                  isDark
                    ? 'bg-slate-700 border-slate-600 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                }`}
              >
                <option value="ALL">
                  {t('all_companies')} ({clientCompanies.length})
                </option>
                {clientCompanies.map((company) => (
                  <option key={company} value={company}>
                    {translateDept(company)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Industry Filter */}
          {industries.length > 0 && (
            <div className="relative flex items-center">
              <Factory className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={industryFilter}
                onChange={(e) => setIndustryFilter(e.target.value)}
                aria-label={t('industry')}
                className={`pl-8 pr-7 py-1.5 rounded-lg text-xs font-semibold border transition-colors focus:outline-none focus:ring-2 focus:ring-[#B50141]/30 focus:border-[#B50141] ${
                  isDark
                    ? 'bg-slate-700 border-slate-600 text-slate-100'
                    : 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                }`}
              >
                <option value="ALL">
                  {t('all_industries')} ({industries.length})
                </option>
                {industries.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>
          )}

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
              <th className="py-3.5 px-6">{t('branch_and_area')}</th>
              <th className="py-3.5 px-6">{t('department')}</th>
              <th className="py-3.5 px-6">{t('industry')}</th>
              <th className="py-3.5 px-6">{t('role')}</th>
              <th className="py-3.5 px-6">{t('status')}</th>
              <th className="py-3.5 px-6 text-right">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center">
                  <Users className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                  <p className={`text-base font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{t('no_employees_found')}</p>
                </td>
              </tr>
            ) : (
              paginatedEmployees.map((emp) => (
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

                  {/* SURESTAFF Branch & Work Area */}
                  <td className="py-4 px-6 whitespace-nowrap">
                    <div className="flex flex-col space-y-0.5">
                      <div className="inline-flex items-center space-x-1.5">
                        {emp.homeBranchCode ? (
                          <>
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold border ${
                                isDark
                                  ? 'bg-[#2E799E]/20 border-[#4BA3CC]/40 text-[#4BA3CC]'
                                  : 'bg-[#2E799E]/10 border-[#2E799E]/30 text-[#2E799E]'
                              }`}
                            >
                              {emp.homeBranchCode}
                            </span>
                            <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              {emp.homeBranchName}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs italic text-slate-400">{t('unassigned_branch')}</span>
                        )}
                      </div>
                      <span className={`text-[11px] flex items-center space-x-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        <MapPin className="w-3 h-3 opacity-70" />
                        <span>{emp.workArea || 'General'}</span>
                      </span>
                    </div>
                  </td>

                  {/* Client Company */}
                  <td className="py-4 px-6">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border ${
                        isDark
                          ? 'bg-[#E90152]/10 border-[#E90152]/30 text-[#ff6b98]'
                          : 'bg-[#B50141]/5 border-[#B50141]/20 text-[#B50141]'
                      }`}
                    >
                      <Building2 className="w-3 h-3 shrink-0 opacity-80" />
                      <span>{translateDept(emp.department)}</span>
                    </span>
                  </td>

                  {/* Industry */}
                  <td className="py-4 px-6">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
                        isDark
                          ? 'bg-slate-700/70 border-slate-600 text-slate-200'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <Factory className="w-3 h-3 shrink-0 opacity-70" />
                      <span>{emp.industry || 'General'}</span>
                    </span>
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

      {/* Pagination Bar for large rosters (500+ employees) */}
      {filteredEmployees.length > 0 && (
        <div
          className={`px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
            isDark
              ? 'border-slate-700 bg-slate-900/40 text-slate-300'
              : 'border-slate-200 bg-slate-50/70 text-slate-600'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="font-medium">
              Showing{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filteredEmployees.length)}
              </strong>{' '}
              of{' '}
              <strong className={isDark ? 'text-white' : 'text-slate-900'}>
                {filteredEmployees.length}
              </strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="Rows per page"
              className={`px-2 py-1 rounded-md border text-xs font-semibold ${
                isDark
                  ? 'bg-slate-800 border-slate-600 text-slate-200'
                  : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold transition disabled:opacity-40 ${
                isDark
                  ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <span className="font-mono font-bold px-2">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold transition disabled:opacity-40 ${
                isDark
                  ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
