import React, { useEffect, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MobileApi } from '../services/api';
import { MobileTimesheetData, ShiftStatus } from '../types';
import { useLanguage } from '../context/LanguageContext';

function formatShiftDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime(iso?: string): string {
  if (!iso) return '--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '--';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function shiftDateByDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

const statusStyles: Record<ShiftStatus, { label: string; cls: string }> = {
  IN_PROGRESS: {
    label: 'Working',
    cls: 'bg-[#B50141]/10 text-[#B50141] dark:bg-[#E90152]/20 dark:text-[#ff6b98]',
  },
  COMPLETED: {
    label: 'Completed',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  LATE: {
    label: 'Late',
    cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
  OFF: {
    label: 'Off',
    cls: 'bg-gray-100 text-gray-600 dark:bg-[#24292E] dark:text-neutral-400',
  },
  VACATION: {
    label: 'Vacation',
    cls: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300',
  },
};

export const TimesheetsView: React.FC = () => {
  const { t } = useLanguage();
  const [refWeekDate, setRefWeekDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [data, setData] = useState<MobileTimesheetData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadTimesheets = useCallback(async (week: string) => {
    setLoading(true);
    try {
      const res = await MobileApi.getTimesheets({ week });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTimesheets(refWeekDate);
  }, [refWeekDate, loadTimesheets]);

  return (
    <div className="p-4 space-y-4 max-w-lg mx-auto pb-8">
      {/* Header + Week Selector */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-gray-900 dark:text-white">{t('timesheets')}</h2>
        <div className="flex items-center gap-1 bg-white dark:bg-[#1D2124] border border-gray-200 dark:border-[#2E343B] rounded-xl p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setRefWeekDate((prev) => shiftDateByDays(prev, -7))}
            aria-label="Previous week"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#24292E] text-gray-700 dark:text-neutral-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-gray-800 dark:text-neutral-200 px-1.5 font-mono">
            {data ? `${data.weekStart.slice(5)} – ${data.weekEnd.slice(5)}` : '...'}
          </span>
          <button
            type="button"
            onClick={() => setRefWeekDate((prev) => shiftDateByDays(prev, 7))}
            aria-label="Next week"
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#24292E] text-gray-700 dark:text-neutral-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekly Totals Strip */}
      {data && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white dark:bg-[#1D2124] rounded-xl p-3 border border-gray-200 dark:border-[#2E343B] text-center">
            <span className="text-[11px] text-gray-500 dark:text-neutral-400 block">{t('regular')}</span>
            <span className="text-sm font-bold text-gray-900 dark:text-white font-mono">
              {data.summary.regularHours.toFixed(1)}h
            </span>
          </div>
          <div className="bg-white dark:bg-[#1D2124] rounded-xl p-3 border border-gray-200 dark:border-[#2E343B] text-center">
            <span className="text-[11px] text-gray-500 dark:text-neutral-400 block">{t('overtime')}</span>
            <span className="text-sm font-bold text-[#B50141] dark:text-[#E90152] font-mono">
              {data.summary.overtimeHours.toFixed(1)}h
            </span>
          </div>
          <div className="bg-white dark:bg-[#1D2124] rounded-xl p-3 border border-gray-200 dark:border-[#2E343B] text-center">
            <span className="text-[11px] text-gray-500 dark:text-neutral-400 block">Total</span>
            <span className="text-sm font-bold text-gray-900 dark:text-white font-mono">
              {data.summary.totalHours.toFixed(1)}h
            </span>
          </div>
        </div>
      )}

      {/* Daily Shifts List */}
      {loading ? (
        <div className="space-y-2.5 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-gray-200 dark:bg-[#1D2124]" />
          ))}
        </div>
      ) : data && data.shifts.length > 0 ? (
        <div className="space-y-2.5">
          {data.shifts.map((shift) => {
            const st = statusStyles[shift.status] || statusStyles.OFF;
            return (
              <div
                key={shift.id}
                className="bg-white dark:bg-[#1D2124] rounded-xl p-3.5 border border-gray-200 dark:border-[#2E343B] shadow-sm flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <span className="text-sm font-bold text-gray-900 dark:text-white block">
                    {formatShiftDate(shift.date)}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-neutral-400 block">
                    {shift.clockInTime
                      ? `${formatTime(shift.clockInTime)} – ${shift.clockOutTime ? formatTime(shift.clockOutTime) : 'Working'}`
                      : shift.notes || 'No punches'}
                  </span>
                  {(shift.branchName || shift.workArea) && (
                    <span className="text-[10px] font-semibold text-[#2E799E] dark:text-[#4BA3CC] block mt-0.5 truncate">
                      {shift.branchCode ? `${shift.branchCode} · ` : ''}
                      {shift.branchName || ''}
                      {shift.branchName && shift.workArea ? ' — ' : ''}
                      {shift.workArea || ''}
                    </span>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>
                    {st.label}
                  </span>
                  <span className="block text-xs font-mono font-bold text-gray-900 dark:text-white mt-1">
                    {shift.hoursWorked > 0 ? `${shift.hoursWorked.toFixed(2)}h` : shift.formattedDuration}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1D2124] rounded-2xl p-6 border border-gray-200 dark:border-[#2E343B] text-center text-xs text-gray-500 dark:text-neutral-400">
          No shifts recorded for this week.
        </div>
      )}
    </div>
  );
};
