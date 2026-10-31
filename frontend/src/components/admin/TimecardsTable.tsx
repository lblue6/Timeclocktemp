import React, { useState } from 'react';
import { TimecardShift, Employee, ShiftStatus } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import {
  Calendar,
  Clock,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  Hourglass,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Edit2,
  Check,
  X,
  Loader2,
} from 'lucide-react';
import { formatLocalDate, stepLocalDate, formatToTimeInput, getWeekDateRange } from '../../utils/dateUtils';

interface TimecardsTableProps {
  shifts: TimecardShift[];
  employees: Employee[];
  totalHours?: number;
  completedCount: number;
  inProgressCount: number;
  isLoading: boolean;
  isDark?: boolean;
  lastNameOrder?: boolean;
  onRefresh: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

/**
 * Helper to combine YYYY-MM-DD date and HH:mm time into an ISO string.
 */
function combineDateAndTime(dateStr: string, timeStr: string): string {
  if (!timeStr) return '';
  const [hours, minutes] = timeStr.split(':');
  const parts = dateStr.split('T')[0].split('-');
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  d.setHours(parseInt(hours, 10), parseInt(minutes, 10), 0, 0);
  return d.toISOString();
}

/**
 * Evaluates whether a HH:mm time input is strictly after the Late threshold:
 * - Saturday: after 05:05 AM (5:00 AM start + 5m grace)
 * - Monday–Friday: after 06:05 AM (6:00 AM start + 5m grace)
 */
function isTimeInputLate(timeStr: string, dateStr?: string): boolean {
  if (!timeStr) return false;
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return false;

  let isSaturday = false;
  if (dateStr) {
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
      isSaturday = d.getDay() === 6;
    }
  }

  const startHour = isSaturday ? 5 : 6;
  return h * 60 + m > startHour * 60 + 5;
}

/**
 * Helper to calculate worked hours live (with 30m lunch deduction for 6h+ shifts).
 */
function calculateLiveHours(
  inTimeStr: string,
  outTimeStr: string,
  isInProgress: boolean,
  status: ShiftStatus
): { hoursDecimal: number; formatted: string } {
  if (status === 'OFF') {
    return { hoursDecimal: 0, formatted: 'Off' };
  }
  if (status === 'VACATION') {
    return { hoursDecimal: 0, formatted: 'Vacation' };
  }
  if (isInProgress || !outTimeStr || !inTimeStr) {
    return { hoursDecimal: 0, formatted: 'In Progress' };
  }

  const [inH, inM] = inTimeStr.split(':').map(Number);
  const [outH, outM] = outTimeStr.split(':').map(Number);
  const inMin = inH * 60 + inM;
  const outMin = outH * 60 + outM;

  let diffMin = outMin - inMin;
  if (diffMin < 0) diffMin += 24 * 60; // Handle shifts spanning past midnight

  const rawHours = diffMin / 60;
  const netHours = rawHours >= 6.0 ? Math.max(0, rawHours - 0.5) : rawHours;
  const hoursDecimal = parseFloat(netHours.toFixed(2));

  const totalMinutes = Math.round(netHours * 60);
  const hoursPart = Math.floor(totalMinutes / 60);
  const minsPart = totalMinutes % 60;

  return {
    hoursDecimal,
    formatted: `${hoursPart}h ${minsPart.toString().padStart(2, '0')}m`,
  };
}

export const TimecardsTable: React.FC<TimecardsTableProps> = ({
  shifts,
  employees,
  completedCount,
  inProgressCount,
  isLoading,
  isDark = false,
  lastNameOrder = false,
  onRefresh,
  onShowToast,
}) => {
  const { t, language } = useLanguage();
  const localeTag = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';

  // View Mode: 'daily' | 'range'
  const [viewMode, setViewMode] = useState<'daily' | 'range'>('daily');

  // Edit Mode & Inline Row Edit States
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [editClockIn, setEditClockIn] = useState<string>('');
  const [editClockOut, setEditClockOut] = useState<string>('');
  const [editIsInProgress, setEditIsInProgress] = useState<boolean>(false);
  const [editStatus, setEditStatus] = useState<ShiftStatus>('IN_PROGRESS');
  const [editNotes, setEditNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Selected single date (defaults to today in local calendar timezone)
  const [selectedDate, setSelectedDate] = useState<string>(formatLocalDate());

  // Range dates
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');

  // Daily Navigation helpers
  const handlePreviousDay = () => {
    setSelectedDate((prev) => stepLocalDate(prev, -1));
  };

  const handleNextDay = () => {
    setSelectedDate((prev) => stepLocalDate(prev, 1));
  };

  const handleToday = () => {
    setSelectedDate(formatLocalDate());
  };

  // Build shift list: in Daily View, ensure every active employee is present so
  // employees without Sign In / Sign Out show as "Off" and can have their status edited at any moment.
  const filteredShifts: TimecardShift[] = React.useMemo(() => {
    if (viewMode === 'daily') {
      const activeEmployees = employees
        .filter((emp) => emp.isActive)
        .filter((emp) => !selectedEmployeeId || emp.id === parseInt(selectedEmployeeId, 10))
        .sort((a, b) => a.badgeNumber.localeCompare(b.badgeNumber));

      if (activeEmployees.length > 0) {
        return activeEmployees.map((emp) => {
          const formattedEmpName = lastNameOrder
            ? `${emp.lastName} ${emp.firstName}`
            : `${emp.firstName} ${emp.lastName}`;
          const existing = shifts.find((s) => s.employeeId === emp.id && s.date === selectedDate);
          if (existing) {
            return {
              ...existing,
              employeeName: formattedEmpName,
            };
          }
          return {
            id: `shift-${emp.id}_${selectedDate}`,
            employeeId: emp.id,
            employeeName: formattedEmpName,
            badgeNumber: emp.badgeNumber,
            date: selectedDate,
            clockInTime: '',
            clockOutTime: undefined,
            hoursWorked: 0,
            formattedDuration: 'Off',
            status: 'OFF' as ShiftStatus,
            notes: 'Off',
          };
        });
      }
    }

    return shifts.filter((s) => {
      if (selectedEmployeeId && s.employeeId !== parseInt(selectedEmployeeId, 10)) {
        return false;
      }
      if (viewMode === 'daily') {
        return s.date === selectedDate;
      } else {
        if (startDate && s.date < startDate) return false;
        if (endDate && s.date > endDate) return false;
        return true;
      }
    });
  }, [shifts, employees, viewMode, selectedDate, startDate, endDate, selectedEmployeeId, lastNameOrder]);

  const filteredTotalHours = filteredShifts
    .reduce((acc, s) => acc + s.hoursWorked, 0)
    .toFixed(2);

  // Active reference week (Monday through Sunday) based on the selected date or start of range
  const activeWeekRange = React.useMemo(() => {
    const refDateStr = viewMode === 'daily' ? selectedDate : startDate || formatLocalDate();
    return getWeekDateRange(refDateStr, localeTag);
  }, [viewMode, selectedDate, startDate, localeTag]);

  // Total worked hours for the active week (filtered by employee if one is selected)
  const weeklyTotalHours = React.useMemo(() => {
    const empFilterId = selectedEmployeeId ? parseInt(selectedEmployeeId, 10) : null;
    const sum = shifts.reduce((acc, s) => {
      if (empFilterId && s.employeeId !== empFilterId) return acc;
      if (s.date >= activeWeekRange.weekStart && s.date <= activeWeekRange.weekEnd) {
        return acc + (s.hoursWorked || 0);
      }
      return acc;
    }, 0);
    return sum.toFixed(2);
  }, [shifts, selectedEmployeeId, activeWeekRange]);

  /**
   * Calculates an individual employee's cumulative worked hours for the Monday-Sunday week
   * containing `dateStr`. Supports live preview while editing a row.
   */
  const getEmployeeWeeklyHours = React.useCallback(
    (employeeId: number, dateStr: string, liveRowHours?: number | null): { total: number; weekLabel: string } => {
      const { weekStart, weekEnd, weekLabel } = getWeekDateRange(dateStr, localeTag);
      let sum = 0;
      let foundTargetDateInShifts = false;

      for (const s of shifts) {
        if (s.employeeId === employeeId && s.date >= weekStart && s.date <= weekEnd) {
          if (s.date === dateStr && liveRowHours !== undefined && liveRowHours !== null) {
            sum += liveRowHours;
            foundTargetDateInShifts = true;
          } else {
            sum += s.hoursWorked || 0;
          }
        }
      }

      if (!foundTargetDateInShifts && liveRowHours !== undefined && liveRowHours !== null) {
        sum += liveRowHours;
      }

      return { total: parseFloat(sum.toFixed(2)), weekLabel };
    },
    [shifts, localeTag]
  );

  const filteredCompleted = filteredShifts.filter(
    (s) => s.status === 'COMPLETED' || (s.status === 'LATE' && Boolean(s.clockOutTime))
  ).length;
  const filteredInProgress = filteredShifts.filter(
    (s) => s.status === 'IN_PROGRESS' || (s.status === 'LATE' && !s.clockOutTime)
  ).length;

  const handleExportCsv = () => {
    let url: string;
    if (viewMode === 'daily') {
      url = api.getExportTimecardsCsvUrl(selectedDate, selectedDate, selectedEmployeeId || undefined);
    } else {
      url = api.getExportTimecardsCsvUrl(startDate || undefined, endDate || undefined, selectedEmployeeId || undefined);
    }
    window.open(url, '_blank');
  };

  // Format date display localized (e.g., "Friday, Aug 21, 2026")
  const dateFormatted = new Date(selectedDate + 'T12:00:00Z').toLocaleDateString(localeTag, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const todayDateStr = formatLocalDate();
  const isSelectedDateFuture = selectedDate > todayDateStr;

  // Expand table card width slightly and tighten column padding when an employee row is actively being edited
  const isAnyRowEditing = Boolean(editingShiftId);
  const cellPaddingX = isAnyRowEditing ? 'px-2.5 lg:px-3' : 'px-6';

  return (
    <div className="space-y-6">
      {/* Day Navigator Bar */}
      <div
        className={`p-4 rounded-2xl border shadow-xs transition-colors flex flex-col md:flex-row items-center justify-between gap-4 ${
          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
        }`}
      >
        {/* Mode Toggle: Daily vs Range */}
        <div className={`flex items-center space-x-1.5 p-1 rounded-xl border ${isDark ? 'bg-slate-900/60 border-slate-700/60' : 'bg-slate-100 border-slate-200'}`}>
          <button
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
              viewMode === 'daily'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 shadow-xs'
                  : 'bg-white text-sky-700 shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900 font-semibold'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{t('daily_view')}</span>
          </button>

          <button
            onClick={() => setViewMode('range')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
              viewMode === 'range'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 shadow-xs'
                  : 'bg-white text-sky-700 shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900 font-semibold'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{t('date_range')}</span>
          </button>
        </div>

        {/* Date Selector Navigation */}
        {viewMode === 'daily' ? (
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePreviousDay}
              className={`p-2 rounded-lg border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-700 hover:bg-slate-600 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs'
              }`}
              title="Previous Day"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center space-x-2">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                  isDark
                    ? 'bg-slate-700 border-slate-600 text-white'
                    : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                }`}
              />
              <span className={`text-xs font-bold hidden sm:inline ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                ({dateFormatted})
              </span>
              {isSelectedDateFuture && (
                <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                  {t('future_off_vacation_only')}
                </span>
              )}
            </div>

            <button
              onClick={handleNextDay}
              className={`p-2 rounded-lg border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-700 hover:bg-slate-600 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs'
              }`}
              title={t('next_day')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={handleToday}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors shadow-2xs ${
                isDark
                  ? 'bg-sky-950/60 border-sky-800 text-sky-300 hover:bg-sky-900/60'
                  : 'bg-sky-50 border-sky-300 text-sky-700 hover:bg-sky-100 font-bold'
              }`}
            >
              {t('today')}
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />
            <span className={isDark ? "text-slate-400 text-xs font-semibold" : "text-slate-600 text-xs font-bold"}>{t('date_to')}</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />
          </div>
        )}
      </div>

      {/* Timecard KPI Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Day Hours (or Range Total Hours) */}
        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {viewMode === 'daily' ? t('day_hours') : t('total_hours')}
            </p>
            <h4 className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
              {filteredTotalHours} <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('hrs')}</span>
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-sky-100/80 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center border border-sky-200/60 dark:border-transparent">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: Week Hours (Mon - Sun) */}
        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <div className="flex items-center space-x-1.5">
              <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {t('week_hours')}
              </p>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  isDark ? 'bg-indigo-950/80 text-indigo-300 border border-indigo-800/70' : 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                }`}
              >
                {activeWeekRange.weekLabel}
              </span>
            </div>
            <h4 className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
              {weeklyTotalHours} <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{t('hrs')}</span>
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-indigo-100/80 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center border border-indigo-200/60 dark:border-transparent">
            <CalendarDays className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Completed Shifts */}
        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {t('completed_shifts')}
            </p>
            <h4 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {viewMode === 'daily' ? filteredCompleted : completedCount}
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/60 dark:border-transparent">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Working Now (In Progress) */}
        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {t('working_now_in_progress')}
            </p>
            <h4 className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
              {viewMode === 'daily' ? filteredInProgress : inProgressCount}
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-100/80 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center border border-amber-200/60 dark:border-transparent">
            <Hourglass className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Table Card — Subtly expands when an employee row is selected for inline editing */}
      <div
        className={`rounded-2xl border overflow-hidden transition-all duration-300 ease-out ${
          isAnyRowEditing
            ? 'w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-2.5rem)] max-w-[1260px] relative left-1/2 -translate-x-1/2 shadow-lg ring-1 ring-sky-500/30'
            : 'w-full shadow-sm'
        } ${
          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200/90'
        }`}
      >
        {/* Filters & Export Header */}
        <div
          className={`p-5 sm:p-6 border-b flex flex-col lg:flex-row gap-4 items-center justify-between ${
            isDark ? 'border-slate-700' : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          {/* Employee Filter */}
          <div className="flex items-center space-x-3 w-full lg:w-auto">
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                isDark
                  ? 'bg-slate-700 border border-slate-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-800 shadow-2xs'
              }`}
            >
              <option value="">{t('all_employees')} (001 - 013)</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {lastNameOrder ? `${emp.lastName} ${emp.firstName}` : `${emp.firstName} ${emp.lastName}`} ({t('badge_short')} #{emp.badgeNumber})
                </option>
              ))}
            </select>

            {selectedEmployeeId && (
              <button
                onClick={() => setSelectedEmployeeId('')}
                className="text-xs text-rose-600 hover:text-rose-700 font-bold"
              >
                {t('clear_filter')}
              </button>
            )}
          </div>

          {/* Actions: Edit Mode Toggle, Refresh, Export */}
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {/* Edit Button */}
            <button
              onClick={() => {
                const next = !isEditMode;
                setIsEditMode(next);
                if (!next) {
                  setEditingShiftId(null);
                }
              }}
              className={`flex items-center space-x-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-all ${
                isEditMode
                  ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                  : isDark
                  ? 'border-slate-700 bg-slate-700/60 hover:bg-slate-700 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold shadow-2xs'
              }`}
              title={t('edit')}
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>{t('edit')}</span>
            </button>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className={`p-2 rounded-lg border transition-colors ${
                isDark ? 'text-slate-400 hover:text-white hover:bg-slate-700 border-transparent' : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border-slate-300 bg-white shadow-2xs'
              }`}
              title={t('refresh')}
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            {/* Export CSV Button */}
            <button
              onClick={handleExportCsv}
              className="flex items-center space-x-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('export_timecards')}</span>
            </button>
          </div>
        </div>

        {/* Timecards Shift List */}
        <div tabIndex={0} role="region" aria-label="Timecards shifts" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead
              className={`font-bold uppercase tracking-wider text-[11px] border-b ${
                isDark
                  ? 'bg-slate-900/50 text-slate-300 border-slate-700'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <tr>
                {/* Circle column when in Edit Mode */}
                {isEditMode && <th className={`py-3.5 ${isAnyRowEditing ? 'px-3 w-10' : 'px-4 w-12'} text-center`}></th>}
                <th className={`py-3.5 ${cellPaddingX} whitespace-nowrap`}>{t('filter_date')}</th>
                <th className={`py-3.5 ${cellPaddingX}`}>{t('employee')}</th>
                <th className={`py-3.5 ${cellPaddingX}`}>{t('badge_number')}</th>
                <th className={`py-3.5 ${cellPaddingX}`}>{t('clock_in')}</th>
                <th className={`py-3.5 ${cellPaddingX}`}>{t('clock_out')}</th>
                <th className={`py-3.5 ${cellPaddingX}`}>{t('hours_worked')}</th>
                <th className={`py-3.5 ${isAnyRowEditing ? 'pl-2.5 pr-1.5' : cellPaddingX}`}>{t('week_hours')}</th>
                <th className={`py-3.5 ${isAnyRowEditing ? 'pl-1.5 pr-3.5 w-px' : cellPaddingX} text-right`}>{t('status')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={isEditMode ? 9 : 8} className="py-12 text-center">
                    <Clock className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                    <p className={`text-base font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{t('no_shifts_for_date')}</p>
                    <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
                      {viewMode === 'daily'
                        ? t('navigate_date_hint')
                        : t('adjust_range_hint')}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => {
                  const isRowEditing = editingShiftId === shift.id;
                  const isShiftFuture = shift.date > todayDateStr;

                  const inFormatted = shift.clockInTime
                    ? new Date(shift.clockInTime).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })
                    : '--';

                  const outFormatted = shift.clockOutTime
                    ? new Date(shift.clockOutTime).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })
                    : shift.status === 'OFF' || shift.status === 'VACATION'
                    ? '--'
                    : 'Working (In Progress)';

                  const hasCompletedHours =
                    shift.status !== 'OFF' &&
                    shift.status !== 'VACATION' &&
                    (shift.status === 'COMPLETED' || Boolean(shift.clockOutTime)) &&
                    shift.hoursWorked > 0;

                  const isOffOrVacationEditing = editStatus === 'OFF' || editStatus === 'VACATION';

                  // Live duration preview if row is currently being edited
                  const liveCalculation = isRowEditing
                    ? calculateLiveHours(editClockIn, editClockOut, editIsInProgress, editStatus)
                    : null;

                  // Individual employee weekly worked hours (Mon - Sun of shift.date)
                  const empWeekly = getEmployeeWeeklyHours(
                    shift.employeeId,
                    shift.date,
                    isRowEditing && liveCalculation ? liveCalculation.hoursDecimal : undefined
                  );

                  return (
                    <tr
                      key={shift.id}
                      className={`transition-colors ${
                        isRowEditing
                          ? isDark
                            ? 'bg-sky-950/40 border-y border-sky-800'
                            : 'bg-sky-50/70 border-y border-sky-300'
                          : isDark
                          ? 'hover:bg-slate-700/40'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* Interactive Selection Circle (when in Edit Mode) */}
                      {isEditMode && (
                        <td className={`py-4 ${isAnyRowEditing ? 'px-3' : 'px-4'} text-center align-middle`}>
                          <button
                            type="button"
                            onClick={() => {
                              if (isRowEditing) {
                                setEditingShiftId(null);
                              } else {
                                setEditingShiftId(shift.id);
                                if (isShiftFuture) {
                                  // Future dates only allow scheduling Off or Vacation (no Sign In / Sign Out times)
                                  setEditStatus(shift.status === 'VACATION' ? 'VACATION' : 'OFF');
                                  setEditClockIn('');
                                  setEditClockOut('');
                                  setEditIsInProgress(false);
                                } else {
                                  setEditStatus(shift.status);
                                  setEditClockIn(shift.clockInTime ? formatToTimeInput(shift.clockInTime) : '');
                                  if (shift.clockOutTime) {
                                    setEditClockOut(formatToTimeInput(shift.clockOutTime));
                                    setEditIsInProgress(false);
                                  } else if (shift.status === 'OFF' || shift.status === 'VACATION') {
                                    setEditClockOut('');
                                    setEditIsInProgress(false);
                                  } else {
                                    setEditClockOut('');
                                    setEditIsInProgress(true);
                                  }
                                }
                                setEditNotes(shift.notes || '');
                              }
                            }}
                            title={isRowEditing ? 'Cancel Edit' : 'Select to edit this shift'}
                            className="group inline-flex items-center justify-center p-1 focus:outline-none"
                          >
                            <div
                              className={`w-5 h-5 rounded-full border-2 transition-all flex items-center justify-center ${
                                isRowEditing
                                  ? 'border-sky-500 bg-sky-500 text-white shadow-xs scale-110'
                                  : isDark
                                  ? 'border-slate-600 bg-slate-800/80 group-hover:border-sky-400 group-hover:scale-105'
                                  : 'border-slate-400 bg-white group-hover:border-sky-600 group-hover:scale-105 shadow-2xs'
                              }`}
                            >
                              {isRowEditing && <Check className="w-3 h-3 stroke-[3]" />}
                            </div>
                          </button>
                        </td>
                      )}

                      {/* Date Column */}
                      <td className={`py-4 ${cellPaddingX} font-semibold whitespace-nowrap ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {shift.date}
                      </td>

                      {/* Employee Name */}
                      <td className={`py-4 ${cellPaddingX} font-bold ${isAnyRowEditing ? 'whitespace-nowrap' : ''} ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {shift.employeeName}
                      </td>

                      {/* Badge # */}
                      <td className={`py-4 ${cellPaddingX} font-mono text-xs whitespace-nowrap`}>
                        <span
                          className={`px-2.5 py-1 rounded-md font-bold border ${
                            isDark
                              ? 'bg-slate-700 border-slate-600 text-slate-200'
                              : 'bg-slate-100 border-slate-300 text-slate-800 shadow-2xs'
                          }`}
                        >
                          {shift.badgeNumber}
                        </span>
                      </td>

                      {/* Sign In (Clock In) */}
                      <td className={`py-4 ${cellPaddingX} font-semibold whitespace-nowrap`}>
                        {isRowEditing ? (
                          <input
                            type="time"
                            disabled={isShiftFuture || isOffOrVacationEditing}
                            title={
                              isShiftFuture
                                ? 'Sign In times cannot be entered for future dates (Off / Vacation only)'
                                : undefined
                            }
                            value={editClockIn}
                            onChange={(e) => {
                              if (isShiftFuture) return;
                              const val = e.target.value;
                              setEditClockIn(val);
                              if (val) {
                                if (isTimeInputLate(val, shift.date)) {
                                  setEditStatus('LATE');
                                } else if (
                                  editStatus === 'OFF' ||
                                  editStatus === 'VACATION' ||
                                  editStatus === 'LATE'
                                ) {
                                  setEditStatus(editIsInProgress || !editClockOut ? 'IN_PROGRESS' : 'COMPLETED');
                                }
                              }
                            }}
                            className={`px-2 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                              isShiftFuture || isOffOrVacationEditing
                                ? 'opacity-40 cursor-not-allowed bg-slate-200 dark:bg-slate-800'
                                : isDark
                                ? 'bg-slate-700 border-slate-600 text-white'
                                : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        ) : shift.clockInTime ? (
                          <span
                            className={`inline-flex items-center space-x-1.5 font-bold ${
                              shift.status === 'LATE'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                shift.status === 'LATE' ? 'bg-rose-500' : 'bg-emerald-500'
                              }`}
                            />
                            <span>{inFormatted}</span>
                          </span>
                        ) : (
                          <span className={`text-xs font-semibold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            --
                          </span>
                        )}
                      </td>

                      {/* Sign Out (Clock Out) */}
                      <td className={`py-4 ${cellPaddingX} font-medium whitespace-nowrap`}>
                        {isRowEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="time"
                              disabled={isShiftFuture || editIsInProgress || isOffOrVacationEditing}
                              title={
                                isShiftFuture
                                  ? 'Sign Out times cannot be entered for future dates (Off / Vacation only)'
                                  : undefined
                              }
                              value={editClockOut}
                              onChange={(e) => {
                                if (isShiftFuture) return;
                                const val = e.target.value;
                                setEditClockOut(val);
                                if (val) {
                                  // Keep LATE status if employee arrived late (> 6:05 AM Mon-Fri or > 5:05 AM Sat)
                                  if (isTimeInputLate(editClockIn, shift.date) || editStatus === 'LATE') {
                                    setEditStatus('LATE');
                                  } else {
                                    setEditStatus('COMPLETED');
                                  }
                                }
                              }}
                              className={`px-2 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                                isShiftFuture || editIsInProgress || isOffOrVacationEditing
                                  ? 'opacity-40 cursor-not-allowed bg-slate-200 dark:bg-slate-800'
                                  : isDark
                                  ? 'bg-slate-700 border-slate-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                              }`}
                            />
                            {!isShiftFuture && (
                              <label className="flex items-center space-x-1.5 text-xs cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  disabled={isOffOrVacationEditing}
                                  checked={editIsInProgress}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setEditIsInProgress(checked);
                                    if (checked) {
                                      setEditClockOut('');
                                      if (isTimeInputLate(editClockIn, shift.date) || editStatus === 'LATE') {
                                        setEditStatus('LATE');
                                      } else {
                                        setEditStatus('IN_PROGRESS');
                                      }
                                    } else if (editClockOut) {
                                      if (isTimeInputLate(editClockIn, shift.date) || editStatus === 'LATE') {
                                        setEditStatus('LATE');
                                      } else {
                                        setEditStatus('COMPLETED');
                                      }
                                    }
                                  }}
                                  className="rounded text-sky-600 focus:ring-sky-500"
                                />
                                <span className={isDark ? 'text-slate-300' : 'text-slate-700 font-semibold'}>{t('in_progress')}</span>
                              </label>
                            )}
                          </div>
                        ) : shift.clockOutTime ? (
                          <span className="inline-flex items-center space-x-1.5">
                            <span className="w-2 h-2 rounded-full bg-slate-500" />
                            <span className={isDark ? 'text-slate-300' : 'text-slate-700 font-semibold'}>{outFormatted}</span>
                          </span>
                        ) : shift.status === 'OFF' || shift.status === 'VACATION' || !shift.clockInTime ? (
                          <span className={`text-xs font-semibold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            --
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1.5 text-amber-600 dark:text-amber-400 font-bold">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            <span>{t('in_progress')}</span>
                          </span>
                        )}
                      </td>

                      {/* Hours Worked */}
                      <td className={`py-4 ${cellPaddingX} whitespace-nowrap`}>
                        {isRowEditing && liveCalculation ? (
                          isOffOrVacationEditing ? (
                            <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                              0.00 {t('hrs')} ({editStatus === 'OFF' ? t('status_off') : t('status_vacation')})
                            </span>
                          ) : !editIsInProgress && liveCalculation.hoursDecimal > 0 ? (
                            <div className="flex items-center space-x-1.5">
                              <span className="px-2 py-1 rounded-md text-xs font-bold bg-sky-600 text-white border border-sky-500 shadow-xs">
                                {liveCalculation.hoursDecimal.toFixed(2)} {t('hrs')}
                              </span>
                              <span className="text-xs text-sky-600 dark:text-sky-400 font-bold">
                                ({liveCalculation.formatted})
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">{t('in_progress')}</span>
                          )
                        ) : hasCompletedHours ? (
                          <div className="flex items-center space-x-2">
                            <span
                              className={`px-2.5 py-1 rounded-md text-xs font-bold border shadow-2xs ${
                                shift.hoursWorked >= 10
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                              }`}
                            >
                              {shift.hoursWorked.toFixed(2)} {t('hrs')}
                            </span>
                            <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600 font-semibold'}`}>
                              ({shift.formattedDuration})
                            </span>
                          </div>
                        ) : shift.status === 'OFF' || shift.status === 'VACATION' ? (
                          <span className={`text-xs font-semibold ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            0.00 {t('hrs')}
                          </span>
                        ) : (
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">--</span>
                        )}
                      </td>

                      {/* Employee Weekly Worked Hours (Mon - Sun) */}
                      <td className={`py-4 ${isAnyRowEditing ? 'pl-2.5 pr-1.5' : cellPaddingX} whitespace-nowrap`}>
                        <div
                          className="inline-flex items-center space-x-1.5"
                          title={`${shift.employeeName} — Week of ${empWeekly.weekLabel}`}
                        >
                          <span
                            className={`px-2.5 py-1 rounded-md text-xs font-bold border shadow-2xs ${
                              empWeekly.total >= 40
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                : empWeekly.total > 0
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800'
                                : isDark
                                ? 'bg-slate-800 text-slate-500 border-slate-700'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {empWeekly.total.toFixed(2)} {t('hrs')}
                          </span>
                          <span className={`text-[11px] hidden xl:inline ${isDark ? 'text-slate-400' : 'text-slate-500 font-medium'}`}>
                            ({empWeekly.weekLabel})
                          </span>
                        </div>
                      </td>

                      {/* Status / Inline Actions */}
                      <td className={`py-4 ${isAnyRowEditing ? 'pl-1.5 pr-3.5 w-px' : cellPaddingX} text-right whitespace-nowrap`}>
                        {isRowEditing ? (
                          <div className="flex items-center justify-end space-x-1.5">
                            {/* Status Dropdown Selector */}
                            <select
                              value={editStatus}
                              onChange={(e) => {
                                const nextStatus = e.target.value as ShiftStatus;
                                setEditStatus(nextStatus);
                                if (nextStatus === 'OFF' || nextStatus === 'VACATION') {
                                  setEditClockIn('');
                                  setEditClockOut('');
                                  setEditIsInProgress(false);
                                } else if (nextStatus === 'IN_PROGRESS') {
                                  setEditIsInProgress(true);
                                  setEditClockOut('');
                                } else if (nextStatus === 'COMPLETED') {
                                  setEditIsInProgress(false);
                                }
                              }}
                              aria-label="Shift Status"
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                                isDark
                                  ? 'bg-slate-700 border-slate-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                              }`}
                            >
                              {!isShiftFuture && (
                                <>
                                  <option value="IN_PROGRESS">{t('status_working')}</option>
                                  <option value="LATE">{t('status_late')}</option>
                                  <option value="COMPLETED">{t('status_completed')}</option>
                                </>
                              )}
                              <option value="OFF">{t('status_off')}</option>
                              <option value="VACATION">{t('status_vacation')}</option>
                            </select>

                            <button
                              onClick={async () => {
                                setIsSaving(true);
                                try {
                                  const isAbsent = editStatus === 'OFF' || editStatus === 'VACATION';
                                  const inIso = isAbsent || !editClockIn ? '' : combineDateAndTime(shift.date, editClockIn);
                                  const outIso =
                                    isAbsent || editIsInProgress || !editClockOut
                                      ? ''
                                      : combineDateAndTime(shift.date, editClockOut);

                                  await api.updateTimecardShift({
                                    employeeId: shift.employeeId,
                                    date: shift.date,
                                    clockInTime: inIso,
                                    clockOutTime: outIso,
                                    status: editStatus,
                                    notes: editNotes.trim() || undefined,
                                  });

                                  onShowToast?.(`Shift for ${shift.employeeName} updated successfully.`, 'success');
                                  setEditingShiftId(null);
                                  onRefresh();
                                } catch (error: any) {
                                  onShowToast?.(error.message || 'Failed to update shift.', 'error');
                                } finally {
                                  setIsSaving(false);
                                }
                              }}
                              disabled={isSaving}
                              title="Save Changes"
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center space-x-1"
                            >
                              {isSaving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              )}
                              <span>{t('save')}</span>
                            </button>
                            <button
                              onClick={() => setEditingShiftId(null)}
                              title="Cancel"
                              className={`p-1.5 rounded-lg border transition-colors ${
                                isDark
                                  ? 'border-slate-700 bg-slate-700 text-slate-300 hover:bg-slate-600'
                                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 shadow-2xs'
                              }`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : shift.status === 'COMPLETED' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-2xs">
                            {t('status_completed')}
                          </span>
                        ) : shift.status === 'LATE' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 shadow-2xs">
                            {t('status_late')}
                          </span>
                        ) : shift.status === 'VACATION' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800 shadow-2xs">
                            {t('status_vacation')}
                          </span>
                        ) : shift.status === 'OFF' ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 shadow-2xs">
                            {t('status_off')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-2xs">
                            {t('status_working')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
