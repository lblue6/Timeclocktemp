import React, { useState } from 'react';
import { TimecardShift, Employee } from '../../types';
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
import { formatLocalDate, stepLocalDate, formatToTimeInput } from '../../utils/dateUtils';

interface TimecardsTableProps {
  shifts: TimecardShift[];
  employees: Employee[];
  totalHours?: number;
  completedCount: number;
  inProgressCount: number;
  isLoading: boolean;
  isDark?: boolean;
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
 * Helper to calculate worked hours live (with 30m lunch deduction for 6h+ shifts).
 */
function calculateLiveHours(
  inTimeStr: string,
  outTimeStr: string,
  isInProgress: boolean
): { hoursDecimal: number; formatted: string } {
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
  onRefresh,
  onShowToast,
}) => {
  const { t } = useLanguage();

  // View Mode: 'daily' | 'range'
  const [viewMode, setViewMode] = useState<'daily' | 'range'>('daily');

  // Edit Mode & Inline Row Edit States
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [editClockIn, setEditClockIn] = useState<string>('');
  const [editClockOut, setEditClockOut] = useState<string>('');
  const [editIsInProgress, setEditIsInProgress] = useState<boolean>(false);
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

  // Filter shifts based on active mode
  const filteredShifts = shifts.filter((s) => {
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

  const filteredTotalHours = filteredShifts
    .reduce((acc, s) => acc + s.hoursWorked, 0)
    .toFixed(2);

  const filteredCompleted = filteredShifts.filter((s) => s.status === 'COMPLETED').length;
  const filteredInProgress = filteredShifts.filter((s) => s.status === 'IN_PROGRESS').length;

  const handleExportCsv = () => {
    let url: string;
    if (viewMode === 'daily') {
      url = api.getExportTimecardsCsvUrl(selectedDate, selectedDate);
    } else {
      url = api.getExportTimecardsCsvUrl(startDate || undefined, endDate || undefined);
    }
    window.open(url, '_blank');
  };

  // Format date display (e.g., "Friday, Aug 21, 2026")
  const dateFormatted = new Date(selectedDate + 'T12:00:00Z').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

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
            </div>

            <button
              onClick={handleNextDay}
              className={`p-2 rounded-lg border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-700 hover:bg-slate-600 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs'
              }`}
              title="Next Day"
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
              Today
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              placeholder="From"
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />
            <span className={isDark ? "text-slate-400 text-xs font-semibold" : "text-slate-600 text-xs font-bold"}>to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="To"
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />
          </div>
        )}
      </div>

      {/* Timecard KPI Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {viewMode === 'daily' ? 'Day Hours' : t('total_hours')}
            </p>
            <h4 className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-0.5">
              {filteredTotalHours} <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>hrs</span>
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-sky-100/80 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center border border-sky-200/60 dark:border-transparent">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Completed Shifts
            </p>
            <h4 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {viewMode === 'daily' ? filteredCompleted : completedCount}
            </h4>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200/60 dark:border-transparent">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div
          className={`p-4 rounded-xl shadow-xs border transition-colors flex items-center justify-between ${
            isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div>
            <p className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              Working Now (In Progress)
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

      {/* Main Table Card */}
      <div
        className={`rounded-2xl shadow-sm border overflow-hidden transition-colors ${
          isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200/90 shadow-sm'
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
                  {emp.firstName} {emp.lastName} (Badge #{emp.badgeNumber})
                </option>
              ))}
            </select>

            {selectedEmployeeId && (
              <button
                onClick={() => setSelectedEmployeeId('')}
                className="text-xs text-rose-600 hover:text-rose-700 font-bold"
              >
                Clear Filter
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
              title="Refresh Timecards"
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
                {/* Circle column when in Edit Mode */}
                {isEditMode && <th className="py-3.5 px-4 w-12 text-center"></th>}
                <th className="py-3.5 px-6">{t('filter_date')}</th>
                <th className="py-3.5 px-6">{t('employee')}</th>
                <th className="py-3.5 px-6">{t('badge_number')}</th>
                <th className="py-3.5 px-6">{t('clock_in')}</th>
                <th className="py-3.5 px-6">{t('clock_out')}</th>
                <th className="py-3.5 px-6">{t('hours_worked')}</th>
                <th className="py-3.5 px-6 text-right">{t('status')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={isEditMode ? 8 : 7} className="py-12 text-center">
                    <Clock className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                    <p className={`text-base font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>No shift records found for this date.</p>
                    <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600 font-medium'}`}>
                      {viewMode === 'daily'
                        ? `Use arrows to navigate to another date or record punches today.`
                        : `Adjust the date range to view records.`}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => {
                  const isRowEditing = editingShiftId === shift.id;

                  const inFormatted = shift.clockInTime
                    ? new Date(shift.clockInTime).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })
                    : 'N/A';

                  const outFormatted = shift.clockOutTime
                    ? new Date(shift.clockOutTime).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })
                    : 'Working (In Progress)';

                  const isComplete = shift.status === 'COMPLETED';

                  // Live duration preview if row is currently being edited
                  const liveCalculation = isRowEditing
                    ? calculateLiveHours(editClockIn, editClockOut, editIsInProgress)
                    : null;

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
                        <td className="py-4 px-4 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              if (isRowEditing) {
                                setEditingShiftId(null);
                              } else {
                                setEditingShiftId(shift.id);
                                setEditClockIn(formatToTimeInput(shift.clockInTime));
                                if (shift.clockOutTime) {
                                  setEditClockOut(formatToTimeInput(shift.clockOutTime));
                                  setEditIsInProgress(false);
                                } else {
                                  setEditClockOut('');
                                  setEditIsInProgress(true);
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
                      <td className={`py-4 px-6 font-semibold whitespace-nowrap ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {shift.date}
                      </td>

                      {/* Employee Name */}
                      <td className={`py-4 px-6 font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {shift.employeeName}
                      </td>

                      {/* Badge # */}
                      <td className="py-4 px-6 font-mono text-xs">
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
                      <td className="py-4 px-6 font-semibold">
                        {isRowEditing ? (
                          <input
                            type="time"
                            value={editClockIn}
                            onChange={(e) => setEditClockIn(e.target.value)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                              isDark
                                ? 'bg-slate-700 border-slate-600 text-white'
                                : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        ) : (
                          <span className="inline-flex items-center space-x-1.5 text-emerald-700 dark:text-emerald-400 font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span>{inFormatted}</span>
                          </span>
                        )}
                      </td>

                      {/* Sign Out (Clock Out) */}
                      <td className="py-4 px-6 font-medium">
                        {isRowEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="time"
                              disabled={editIsInProgress}
                              value={editClockOut}
                              onChange={(e) => setEditClockOut(e.target.value)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                                editIsInProgress
                                  ? 'opacity-40 cursor-not-allowed bg-slate-200 dark:bg-slate-800'
                                  : isDark
                                  ? 'bg-slate-700 border-slate-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                              }`}
                            />
                            <label className="flex items-center space-x-1.5 text-xs cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={editIsInProgress}
                                onChange={(e) => {
                                  setEditIsInProgress(e.target.checked);
                                  if (e.target.checked) setEditClockOut('');
                                }}
                                className="rounded text-sky-600 focus:ring-sky-500"
                              />
                              <span className={isDark ? 'text-slate-300' : 'text-slate-700 font-semibold'}>In Progress</span>
                            </label>
                          </div>
                        ) : shift.clockOutTime ? (
                          <span className="inline-flex items-center space-x-1.5">
                            <span className="w-2 h-2 rounded-full bg-slate-500" />
                            <span className={isDark ? 'text-slate-300' : 'text-slate-700 font-semibold'}>{outFormatted}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1.5 text-amber-600 dark:text-amber-400 font-bold">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            <span>In Progress</span>
                          </span>
                        )}
                      </td>

                      {/* Hours Worked */}
                      <td className="py-4 px-6">
                        {isRowEditing && liveCalculation ? (
                          !editIsInProgress && liveCalculation.hoursDecimal > 0 ? (
                            <div className="flex items-center space-x-2">
                              <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-sky-600 text-white border border-sky-500 shadow-xs">
                                {liveCalculation.hoursDecimal.toFixed(2)} hrs
                              </span>
                              <span className="text-xs text-sky-600 dark:text-sky-400 font-bold">
                                ({liveCalculation.formatted})
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">In Progress</span>
                          )
                        ) : isComplete ? (
                          <div className="flex items-center space-x-2">
                            <span
                              className={`px-2.5 py-1 rounded-md text-xs font-bold border shadow-2xs ${
                                shift.hoursWorked >= 10
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                              }`}
                            >
                              {shift.hoursWorked.toFixed(2)} hrs
                            </span>
                            <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600 font-semibold'}`}>
                              ({shift.formattedDuration})
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">--</span>
                        )}
                      </td>

                      {/* Status / Inline Actions */}
                      <td className="py-4 px-6 text-right">
                        {isRowEditing ? (
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={async () => {
                                if (!editClockIn) {
                                  onShowToast?.('Clock In time is required.', 'error');
                                  return;
                                }

                                setIsSaving(true);
                                try {
                                  const inIso = combineDateAndTime(shift.date, editClockIn);
                                  const outIso = editIsInProgress ? '' : combineDateAndTime(shift.date, editClockOut);

                                  await api.updateTimecardShift({
                                    employeeId: shift.employeeId,
                                    date: shift.date,
                                    clockInTime: inIso,
                                    clockOutTime: outIso,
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
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center space-x-1"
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
                        ) : isComplete ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shadow-2xs">
                            Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-2xs">
                            Working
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
