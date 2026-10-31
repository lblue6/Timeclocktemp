import React, { useState } from 'react';
import { Punch, Employee, PunchType } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { api } from '../../services/api';
import {
  Calendar,
  Clock,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Check,
  X,
  Loader2,
} from 'lucide-react';
import { formatLocalDate, stepLocalDate, formatToDateTimeLocal } from '../../utils/dateUtils';

interface PunchHistoryTableProps {
  punches: Punch[];
  employees: Employee[];
  isLoading: boolean;
  isDark?: boolean;
  lastNameOrder?: boolean;
  onRefresh: () => void;
  onDeletePunch: (id: number) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PunchHistoryTable: React.FC<PunchHistoryTableProps> = ({
  punches,
  employees,
  isLoading,
  isDark = false,
  lastNameOrder = false,
  onRefresh,
  onDeletePunch,
  onShowToast,
}) => {
  const { t, language } = useLanguage();
  const localeTag = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';

  // View Mode: 'all' | 'daily' | 'range'
  const [viewMode, setViewMode] = useState<'all' | 'daily' | 'range'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(formatLocalDate());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Edit Mode & Inline Editing States
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [editingPunchId, setEditingPunchId] = useState<number | null>(null);
  const [editTimestamp, setEditTimestamp] = useState<string>('');
  const [editPunchType, setEditPunchType] = useState<PunchType>('IN');
  const [editNotes, setEditNotes] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const handlePreviousDay = () => {
    setSelectedDate((prev) => stepLocalDate(prev, -1));
  };

  const handleNextDay = () => {
    setSelectedDate((prev) => stepLocalDate(prev, 1));
  };

  const filteredPunches = punches.filter((p) => {
    if (selectedEmployeeId && p.employeeId !== parseInt(selectedEmployeeId, 10)) {
      return false;
    }

    const punchDate = formatLocalDate(p.punchedAt);

    if (viewMode === 'daily') {
      return punchDate === selectedDate;
    } else if (viewMode === 'range') {
      if (startDate && punchDate < startDate) return false;
      if (endDate && punchDate > endDate) return false;
      return true;
    }
    return true;
  });

  const handleExportCsv = () => {
    let url: string;
    if (viewMode === 'daily') {
      url = api.getExportCsvUrl(selectedDate, selectedDate, selectedEmployeeId || undefined);
    } else {
      url = api.getExportCsvUrl(startDate || undefined, endDate || undefined, selectedEmployeeId || undefined);
    }
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* View Mode & Day Navigation Bar */}
      <div
        className={`p-4 rounded-2xl border shadow-xs transition-colors flex flex-col md:flex-row items-center justify-between gap-4 ${
          isDark ? 'bg-slate-800 border-slate-700 text-white' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
        }`}
      >
        <div className={`flex items-center space-x-1.5 p-1 rounded-xl border ${isDark ? 'bg-slate-900/60 border-slate-700/60' : 'bg-slate-100 border-slate-200'}`}>
          <button
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 ${
              viewMode === 'daily'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 shadow-xs'
                  : 'bg-white text-sky-700 shadow-xs font-bold'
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
                  : 'bg-white text-sky-700 shadow-xs font-bold'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900 font-semibold'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{t('date_range')}</span>
          </button>

          <button
            onClick={() => setViewMode('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              viewMode === 'all'
                ? isDark
                  ? 'bg-slate-800 text-sky-400 shadow-xs'
                  : 'bg-white text-sky-700 shadow-xs font-bold'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900 font-semibold'
            }`}
          >
            {t('all_logs')}
          </button>
        </div>

        {viewMode === 'daily' ? (
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePreviousDay}
              className={`p-2 rounded-lg border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-700 hover:bg-slate-600 text-slate-200'
                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-2xs'
              }`}
              title={t('previous_day')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                isDark ? 'bg-slate-700 border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
              }`}
            />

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
              onClick={() => setSelectedDate(formatLocalDate())}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors shadow-2xs ${
                isDark
                  ? 'bg-sky-950/60 border-sky-800 text-sky-300 hover:bg-sky-900/60'
                  : 'bg-sky-50 border-sky-300 text-sky-700 hover:bg-sky-100 font-bold'
              }`}
            >
              {t('today')}
            </button>
          </div>
        ) : viewMode === 'range' ? (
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
        ) : null}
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
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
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

          {/* Action Buttons: Edit Toggle, Refresh, Export */}
          <div className="flex items-center space-x-3 w-full lg:w-auto justify-end">
            {/* Edit Button */}
            <button
              onClick={() => {
                const next = !isEditMode;
                setIsEditMode(next);
                if (!next) {
                  setEditingPunchId(null);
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
              title="Refresh Punch History"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            {/* Export CSV Button */}
            <button
              onClick={handleExportCsv}
              className="flex items-center space-x-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('export_csv')}</span>
            </button>
          </div>
        </div>

        {/* Punch Table */}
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
                <th className="py-3.5 px-6">{t('raw_timestamp')}</th>
                <th className="py-3.5 px-6">{t('employee')}</th>
                <th className="py-3.5 px-6">{t('badge_number')}</th>
                <th className="py-3.5 px-6">{t('punch_type')}</th>
                <th className="py-3.5 px-6">{t('notes')}</th>
                <th className="py-3.5 px-6 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-slate-700/60 text-slate-300' : 'divide-slate-200 text-slate-800'}`}>
              {filteredPunches.length === 0 ? (
                <tr>
                  <td colSpan={isEditMode ? 7 : 6} className="py-12 text-center">
                    <Clock className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                    <p className={`text-base font-bold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{t('no_punches_found')}</p>
                  </td>
                </tr>
              ) : (
                filteredPunches.map((punch) => {
                  const isRowEditing = editingPunchId === punch.id;
                  const date = new Date(punch.punchedAt);
                  const isPunchIn = punch.punchType === 'IN';

                  return (
                    <tr
                      key={punch.id}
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
                                setEditingPunchId(null);
                              } else {
                                setEditingPunchId(punch.id);
                                setEditTimestamp(formatToDateTimeLocal(punch.punchedAt));
                                setEditPunchType(punch.punchType);
                                setEditNotes(punch.notes || '');
                              }
                            }}
                            title={isRowEditing ? 'Cancel Edit' : 'Select to edit this punch'}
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

                      {/* Timestamp */}
                      <td className="py-4 px-6">
                        {isRowEditing ? (
                          <input
                            type="datetime-local"
                            value={editTimestamp}
                            onChange={(e) => setEditTimestamp(e.target.value)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                              isDark
                                ? 'bg-slate-700 border-slate-600 text-white'
                                : 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                            }`}
                          />
                        ) : (
                          <>
                            <div className={`font-bold flex items-center flex-wrap gap-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                              <span>
                                {date.toLocaleTimeString('en-US', {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  second: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                              {punch.rawPunchedAt && Math.abs(new Date(punch.rawPunchedAt).getTime() - date.getTime()) >= 30000 && (
                                <span
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800 shadow-2xs"
                                  title={`${t('real_label')}: ${new Date(punch.rawPunchedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })}`}
                                >
                                  {t('snapped_label')} ({t('real_label')}: {new Date(punch.rawPunchedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })})
                                </span>
                              )}
                            </div>
                            <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500 font-semibold'}`}>
                              {date.toLocaleDateString(localeTag, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}
                            </div>
                          </>
                        )}
                      </td>

                      {/* Employee */}
                      <td className={`py-4 px-6 font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {punch.employeeName || t('unknown_employee')}
                      </td>

                      {/* Badge */}
                      <td className="py-4 px-6 font-mono text-xs">
                        <span
                          className={`px-2.5 py-1 rounded-md font-bold border ${
                            isDark
                              ? 'bg-slate-700 border-slate-600 text-slate-200'
                              : 'bg-slate-100 border-slate-300 text-slate-800 shadow-2xs'
                          }`}
                        >
                          {punch.badgeNumber}
                        </span>
                      </td>

                      {/* Type */}
                      <td className="py-4 px-6">
                        {isRowEditing ? (
                          <div className="inline-flex rounded-lg border p-0.5 bg-slate-100 dark:bg-slate-700/60 border-slate-200 dark:border-slate-600">
                            <button
                              type="button"
                              onClick={() => setEditPunchType('IN')}
                              className={`px-2 py-1 rounded-md text-xs font-bold transition-all ${
                                editPunchType === 'IN'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                              }`}
                            >
                              IN
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditPunchType('OUT')}
                              className={`px-2 py-1 rounded-md text-xs font-bold transition-all ${
                                editPunchType === 'OUT'
                                  ? 'bg-sky-600 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                              }`}
                            >
                              OUT
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border shadow-2xs ${
                              isPunchIn
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800'
                            }`}
                          >
                            {isPunchIn ? t('sign_in') : t('sign_out')}
                          </span>
                        )}
                      </td>

                      {/* Notes */}
                      <td className={`py-4 px-6 text-xs ${isDark ? 'text-slate-400' : 'text-slate-700 font-medium'}`}>
                        {isRowEditing ? (
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder={t('edit_notes_placeholder')}
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                              isDark
                                ? 'bg-slate-700 border-slate-600 text-white'
                                : 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                            }`}
                          />
                        ) : (
                          punch.notes || t('kiosk_mode')
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-6 text-right">
                        {isRowEditing ? (
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={async () => {
                                if (!editTimestamp) {
                                  onShowToast?.('Timestamp is required.', 'error');
                                  return;
                                }

                                setIsSaving(true);
                                try {
                                  const dateObj = new Date(editTimestamp);
                                  await api.updatePunch(punch.id, {
                                    punchedAt: dateObj.toISOString(),
                                    punchType: editPunchType,
                                    notes: editNotes.trim() || undefined,
                                  });

                                  onShowToast?.('Punch record updated successfully.', 'success');
                                  setEditingPunchId(null);
                                  onRefresh();
                                } catch (error: any) {
                                  onShowToast?.(error.message || 'Failed to update punch record.', 'error');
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
                              onClick={() => setEditingPunchId(null)}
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
                        ) : (
                          <button
                            onClick={() => onDeletePunch(punch.id)}
                            title="Delete Punch Record"
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors border border-transparent hover:border-rose-200"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
