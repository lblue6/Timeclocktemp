import React from 'react';
import { RefreshCw, Clock, TrendingUp, ArrowRight } from 'lucide-react';
import { MobileDashboardData, MobileView } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface DashboardViewProps {
  data: MobileDashboardData | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (view: MobileView) => void;
}

function formatTime(iso?: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatDateShort(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  loading,
  onRefresh,
  onNavigate,
}) => {
  const { t } = useLanguage();

  if (loading && !data) {
    return (
      <div className="p-4 space-y-4 animate-pulse max-w-lg mx-auto">
        <div className="h-36 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        <div className="h-28 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-24 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
          <div className="h-24 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-center space-y-3">
        <p className="text-sm text-gray-500 dark:text-neutral-400">Unable to load dashboard data.</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const statusBadge = {
    WORKING: {
      label: t('working'),
      cls: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
      dot: 'bg-emerald-400 animate-pulse',
    },
    LATE: {
      label: t('late'),
      cls: 'bg-amber-500/20 border-amber-400/40 text-amber-200',
      dot: 'bg-amber-400 animate-pulse',
    },
    COMPLETED_TODAY: {
      label: t('completed'),
      cls: 'bg-white/15 border-white/25 text-white',
      dot: 'bg-emerald-300',
    },
    VACATION: {
      label: t('vacation'),
      cls: 'bg-purple-500/20 border-purple-400/40 text-purple-200',
      dot: 'bg-purple-400',
    },
    OFF_SHIFT: {
      label: t('offShift'),
      cls: 'bg-white/10 border-white/20 text-neutral-200',
      dot: 'bg-neutral-400',
    },
  }[data.currentStatus];

  const regularPct = Math.min(80, Math.round((data.weeklySummary.regularHours / data.weeklySummary.goalHours) * 100));
  const otPct = Math.min(20, Math.round((data.weeklySummary.overtimeHours / data.weeklySummary.goalHours) * 100));

  return (
    <div className="p-4 space-y-4 max-w-lg mx-auto pb-8">
      {/* Live Status Hero Card (SureStaff Black + Crimson Accent) */}
      <section className="bg-[#0B0D10] text-white rounded-2xl p-4 shadow-md border-b-[3px] border-[#B50141] dark:border-[#E90152] space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-neutral-400">{t('welcomeBack')}</p>
            <h2 className="text-lg font-bold truncate">
              {data.employee.firstName} {data.employee.lastName}
            </h2>
            <p className="text-xs text-neutral-300">
              Badge #{data.employee.badgeNumber} · {data.employee.role}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${statusBadge.cls}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
              {statusBadge.label}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh dashboard"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-white/15 text-xs">
          <div>
            <span className="text-neutral-400 text-[11px] block">{t('clockedIn')}</span>
            <span className="font-semibold text-sm">
              {data.todayShift?.clockInTime ? formatTime(data.todayShift.clockInTime) : '--:--'}
            </span>
          </div>
          <div>
            <span className="text-neutral-400 text-[11px] block">{t('shiftSchedule')}</span>
            <span className="font-semibold text-sm">
              {data.shiftSchedule.weekdayStart} – {data.shiftSchedule.weekdayEnd}
            </span>
          </div>
        </div>
      </section>

      {/* Weekly 50h Progress Card */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-800 dark:text-neutral-200">
            {t('currentWeekHours')}
          </span>
          <span className="text-xs font-bold text-[#B50141] dark:text-[#E90152] font-mono">
            {data.weeklySummary.totalHours.toFixed(1)} / {data.weeklySummary.goalHours.toFixed(1)} h
          </span>
        </div>

        <div className="w-full h-3 bg-gray-100 dark:bg-[#2E343B] rounded-full overflow-hidden flex">
          <div
            className="bg-black dark:bg-white h-full transition-all duration-500"
            style={{ width: `${regularPct}%` }}
          />
          <div
            className="bg-[#B50141] dark:bg-[#E90152] h-full transition-all duration-500"
            style={{ width: `${otPct}%` }}
          />
        </div>

        <div className="flex justify-between text-xs text-gray-500 dark:text-neutral-400">
          <span>
            {t('regular')}:{' '}
            <strong className="text-gray-900 dark:text-white">
              {data.weeklySummary.regularHours.toFixed(1)}h
            </strong>
          </span>
          <span>
            {t('overtime')}:{' '}
            <strong className="text-[#B50141] dark:text-[#E90152]">
              {data.weeklySummary.overtimeHours.toFixed(1)}h
            </strong>
          </span>
          <span>
            {t('onTime')}:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {data.weeklySummary.onTimeRate}%
            </strong>
          </span>
        </div>
      </section>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('timesheets')}
          className="bg-white dark:bg-[#1D2124] rounded-2xl p-3.5 border border-gray-200 dark:border-[#2E343B] shadow-sm text-left hover:border-[#B50141] dark:hover:border-[#E90152] active:scale-[0.99] transition"
        >
          <div className="flex items-center justify-between text-gray-500 dark:text-neutral-400 mb-1">
            <span className="text-xs">{t('timesheets')}</span>
            <Clock className="w-4 h-4 text-[#B50141] dark:text-[#E90152]" />
          </div>
          <div className="text-base font-bold text-gray-900 dark:text-white">
            {data.weeklySummary.completedShifts}{' '}
            {data.weeklySummary.completedShifts === 1 ? 'Shift' : 'Shifts'}
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-[#B50141] dark:text-[#E90152] font-semibold mt-1">
            {t('viewPunches')} <ArrowRight className="w-3 h-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pay-history')}
          className="bg-white dark:bg-[#1D2124] rounded-2xl p-3.5 border border-gray-200 dark:border-[#2E343B] shadow-sm text-left hover:border-[#B50141] dark:hover:border-[#E90152] active:scale-[0.99] transition"
        >
          <div className="flex items-center justify-between text-gray-500 dark:text-neutral-400 mb-1">
            <span className="text-xs">{t('estWeekPay')}</span>
            <TrendingUp className="w-4 h-4 text-[#B50141] dark:text-[#E90152]" />
          </div>
          <div className="text-base font-bold text-gray-900 dark:text-white">
            {data.weeklySummary.estimatedGrossPay !== null
              ? `$${data.weeklySummary.estimatedGrossPay.toFixed(2)}`
              : `${data.weeklySummary.totalHours.toFixed(1)} hrs`}
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-[#B50141] dark:text-[#E90152] font-semibold mt-1">
            {t('viewHistory')} <ArrowRight className="w-3 h-3" />
          </span>
        </button>
      </div>

      {/* Recent Punches List */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-2.5 transition-colors">
        <h3 className="text-xs font-bold text-gray-900 dark:text-white">{t('recentPunches')}</h3>
        {data.recentPunches.length === 0 ? (
          <p className="text-xs text-gray-400 dark:text-neutral-500 py-3 text-center">
            {t('noPunchesYet')}
          </p>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-[#2E343B]">
            {data.recentPunches.map((punch) => (
              <div key={punch.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-gray-900 dark:text-white block">
                    {formatDateShort(punch.punchedAt)} ·{' '}
                    {punch.punchType === 'IN' ? 'Clock In' : 'Clock Out'}
                  </span>
                  <span className="text-[11px] text-gray-500 dark:text-neutral-400 truncate block">
                    {punch.notes || 'Plant Kiosk'}
                  </span>
                </div>
                <span
                  className={`font-mono font-semibold shrink-0 ${
                    punch.punchType === 'IN'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-gray-700 dark:text-neutral-300'
                  }`}
                >
                  {formatTime(punch.punchedAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
