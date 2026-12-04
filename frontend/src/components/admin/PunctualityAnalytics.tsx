import React, { useState, useMemo } from 'react';
import { Branch, Employee, TimecardShift, ShiftStatus, SystemSettings } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import {
  formatLocalDate,
  stepLocalDate,
  getWeekDateRange,
} from '../../utils/dateUtils';
import {
  Award,
  Clock,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  MessageSquareText,
  Users,
  Building2,
} from 'lucide-react';

interface PunctualityAnalyticsProps {
  shifts: TimecardShift[];
  employees: Employee[];
  branches?: Branch[];
  lockedBranchId?: number | null;
  settings?: SystemSettings | null;
  isDark?: boolean;
}

type PeriodMode = 'week' | 'month' | 'last30';

/**
 * Mandatory weekly schedule constant:
 * 5 days (Mon–Fri) * 10 net hours/day = 50 mandatory hours (40h Regular + 10h Mandatory Overtime).
 */
const MANDATORY_WEEKLY_HOURS = 50;
const BASE_REGULAR_WEEKLY_HOURS = 40;
const DAILY_MANDATORY_HOURS = 10;

interface DailyShiftEntry {
  date: string;
  dayOfWeek: number;
  isSaturday: boolean;
  weekdayShort: string;
  shortLabel: string;
  status: 'ON_TIME' | 'LATE' | 'OFF' | 'VACATION' | 'UNRECORDED';
  hours: number;
  note?: string;
}

interface EmployeeVisualMetric {
  employeeId: number;
  firstName: string;
  lastName: string;
  employeeName: string;
  badgeNumber: string;
  totalHours: number;
  monFriHours: number;
  baseRegularHours: number; // 0 to 40h
  mandatoryOtHours: number; // 40 to 50h (10h mandatory OT)
  saturdayHours: number; // Saturday extra hours
  onTimeShifts: number;
  lateShifts: number;
  absencesOff: number;
  vacationDays: number;
  attendedShifts: number;
  punctualityRate: number;
  attendanceRate: number;
  mandatoryGoalPct: number;
  efficiencyScore: number;
  latestNote: string;
  dailyBlocks: DailyShiftEntry[];
  weekdayMap: Record<number, { hours: number; status: DailyShiftEntry['status']; note?: string }>;
}

/**
 * Generates an array of Monday–Saturday dates in 'YYYY-MM-DD' format,
 * strictly excluding Sundays (dayOfWeek === 0).
 */
function getNonSundayDates(
  startStr: string,
  endStr: string,
  locale: string
): Array<{
  date: string;
  dayOfWeek: number;
  isSaturday: boolean;
  weekdayShort: string;
  shortLabel: string;
}> {
  if (!startStr || !endStr || startStr > endStr) return [];
  const list: Array<{
    date: string;
    dayOfWeek: number;
    isSaturday: boolean;
    weekdayShort: string;
    shortLabel: string;
  }> = [];

  let curr = startStr;
  let guard = 0;
  while (curr <= endStr && guard < 90) {
    guard++;
    const [y, m, d] = curr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d, 12, 0, 0);
    const dow = dateObj.getDay();
    if (dow !== 0) {
      list.push({
        date: curr,
        dayOfWeek: dow,
        isSaturday: dow === 6,
        weekdayShort: dateObj.toLocaleDateString(locale, { weekday: 'short' }),
        shortLabel: dateObj.toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
      });
    }
    curr = stepLocalDate(curr, 1);
  }
  return list;
}

/**
 * Circular SVG Ring Gauge used inside the top 3 spotlight cards.
 */
const CircularRingGauge: React.FC<{
  percentage: number;
  colorHex: string;
  trackHex: string;
  label: string;
}> = ({ percentage, colorHex, trackHex, label }) => {
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-[72px] h-[72px] flex items-center justify-center shrink-0">
      <svg className="w-[72px] h-[72px] -rotate-90" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r={radius} fill="none" stroke={trackHex} strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke={colorHex}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-xs font-extrabold">{label}</span>
    </div>
  );
};

/**
 * Solid SVG Pie Chart with Exploded Slice Effect & Embedded Percentage Labels.
 * Matches the solid pie chart style from the reference infographic image.
 */
const SolidPieChart: React.FC<{
  segments: Array<{ key: string; label: string; count: number; pct: number; color: string }>;
  isDark: boolean;
}> = ({ segments, isDark }) => {
  const cx = 90;
  const cy = 90;
  const radius = 72;

  if (segments.length <= 1) {
    const single = segments[0] || { label: 'On Time', pct: 100, color: '#0284C7', count: 0 };
    return (
      <svg viewBox="0 0 180 180" className="w-44 h-44 select-none shrink-0">
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill={single.color}
          stroke={isDark ? '#1E293B' : '#FFFFFF'}
          strokeWidth="2"
        >
          <title>{`${single.label}: ${single.pct}% (${single.count})`}</title>
        </circle>
        <text
          x={cx}
          y={cy - 4}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="22"
          fontWeight="800"
        >
          {single.pct}%
        </text>
        <text
          x={cx}
          y={cy + 16}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          fontWeight="700"
          opacity="0.92"
        >
          {single.label}
        </text>
      </svg>
    );
  }

  let currentAngle = -Math.PI / 2; // Start at 12 o'clock

  return (
    <svg viewBox="0 0 180 180" className="w-44 h-44 select-none shrink-0 overflow-visible">
      {segments.map((seg, idx) => {
        const sliceAngle = (seg.pct / 100) * (2 * Math.PI);
        const startAngle = currentAngle;
        const endAngle = currentAngle + sliceAngle;
        const midAngle = startAngle + sliceAngle / 2;
        currentAngle = endAngle;

        // Subtle exploded offset for secondary slices (like the reference image)
        const explodeOffset = idx > 0 ? 4.5 : 0;
        const offsetX = Math.cos(midAngle) * explodeOffset;
        const offsetY = Math.sin(midAngle) * explodeOffset;

        const x1 = cx + offsetX + radius * Math.cos(startAngle);
        const y1 = cy + offsetY + radius * Math.sin(startAngle);
        const x2 = cx + offsetX + radius * Math.cos(endAngle);
        const y2 = cy + offsetY + radius * Math.sin(endAngle);

        const largeArcFlag = sliceAngle > Math.PI ? 1 : 0;
        const pathData = [
          `M ${cx + offsetX} ${cy + offsetY}`,
          `L ${x1} ${y1}`,
          `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`,
          'Z',
        ].join(' ');

        // Label coordinates at 60% of radius along the bisector
        const labelRadius = radius * 0.6;
        const labelX = cx + offsetX + labelRadius * Math.cos(midAngle);
        const labelY = cy + offsetY + labelRadius * Math.sin(midAngle);

        return (
          <g key={seg.key} className="transition-transform duration-300 hover:scale-[1.03]">
            <path
              d={pathData}
              fill={seg.color}
              stroke={isDark ? '#1E293B' : '#FFFFFF'}
              strokeWidth="2.5"
              strokeLinejoin="round"
            >
              <title>{`${seg.label}: ${seg.pct}% (${seg.count})`}</title>
            </path>
            {seg.pct >= 10 && (
              <text
                x={labelX}
                y={labelY + 4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="12"
                fontWeight="800"
                className="pointer-events-none"
              >
                {seg.pct}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

/**
 * Visual Chart-Driven Punctuality & Workforce Efficiency Dashboard.
 * Supports both an All-Employees comparative view and an exclusive Single-Employee visual view,
 * enforcing the 50-hour mandatory weekly schedule (40h Regular + 10h Mandatory OT).
 */
export const PunctualityAnalytics: React.FC<PunctualityAnalyticsProps> = ({
  shifts,
  employees,
  branches = [],
  lockedBranchId = null,
  settings,
  isDark = false,
}) => {
  const { t, language } = useLanguage();
  const todayDateStr = formatLocalDate();

  const localeTag = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';

  const [periodMode, setPeriodMode] = useState<PeriodMode>('week');
  const [referenceWeekDate, setReferenceWeekDate] = useState<string>(todayDateStr);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [hoveredEmpId, setHoveredEmpId] = useState<number | null>(null);

  // Theme-harmonized chart palette matching the reference infographic style in both Dark & Light modes
  const palette = useMemo(
    () => ({
      cyan: isDark ? '#00B4D8' : '#0284C7', // Regular Hours (0–40h) & On-Time
      teal: isDark ? '#14B8A6' : '#0D9488', // Mandatory Overtime (40–50h)
      lime: isDark ? '#A3E635' : '#84CC16', // Attendance & Saturday Extra Hours
      amber: isDark ? '#FBBF24' : '#F59E0B', // Late Arrivals
      rose: isDark ? '#FB7185' : '#E11D48', // Mon–Fri Absences (Off)
      purple: isDark ? '#C084FC' : '#9333EA', // Vacation
      slate: isDark ? '#64748B' : '#475569', // Neutral / Unrecorded
      gridLine: isDark ? '#334155' : '#E2E8F0',
      axisText: isDark ? '#94A3B8' : '#64748B',
    }),
    [isDark]
  );

  // Active period boundaries (Sundays excluded)
  const activePeriod = useMemo(() => {
    if (periodMode === 'week') {
      const { weekStart } = getWeekDateRange(referenceWeekDate);
      const saturdayEnd = stepLocalDate(weekStart, 5);
      const sObj = new Date(weekStart + 'T12:00:00');
      const eObj = new Date(saturdayEnd + 'T12:00:00');
      return {
        startDate: weekStart,
        endDate: saturdayEnd,
        label: `${sObj.toLocaleDateString(localeTag, {
          month: 'short',
          day: 'numeric',
        })} – ${eObj.toLocaleDateString(localeTag, { month: 'short', day: 'numeric' })}`,
      };
    }
    if (periodMode === 'month') {
      const [y, m] = todayDateStr.split('-').map(Number);
      const firstDay = `${y}-${String(m).padStart(2, '0')}-01`;
      const lastDayObj = new Date(y, m, 0, 12, 0, 0);
      return {
        startDate: firstDay,
        endDate: formatLocalDate(lastDayObj),
        label: lastDayObj.toLocaleDateString(localeTag, { month: 'long', year: 'numeric' }),
      };
    }
    const start30 = stepLocalDate(todayDateStr, -29);
    return {
      startDate: start30,
      endDate: todayDateStr,
      label: t('period_last_30_days'),
    };
  }, [periodMode, referenceWeekDate, todayDateStr, localeTag, t]);

  const periodDates = useMemo(
    () => getNonSundayDates(activePeriod.startDate, activePeriod.endDate, localeTag),
    [activePeriod, localeTag]
  );

  const shiftLookup = useMemo(() => {
    const map = new Map<string, TimecardShift>();
    for (const s of shifts) {
      map.set(`${s.employeeId}_${s.date}`, s);
    }
    return map;
  }, [shifts]);

  // Identify Mon–Fri dates with active plant operations so unrecorded days don't penalize attendance
  const activePlantDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of shifts) {
      if (
        s.date >= activePeriod.startDate &&
        s.date <= activePeriod.endDate &&
        (s.status === 'COMPLETED' ||
          s.status === 'IN_PROGRESS' ||
          s.status === 'LATE' ||
          s.status === 'VACATION' ||
          s.hoursWorked > 0 ||
          Boolean(s.clockInTime))
      ) {
        set.add(s.date);
      }
    }
    return set;
  }, [shifts, activePeriod]);

  // Compute per-employee visual metrics (including the 50h Mandatory Schedule breakdown)
  const employeeMetrics: EmployeeVisualMetric[] = useMemo(() => {
    const activeRoster = employees
      .filter((e) => e.isActive)
      .sort((a, b) => a.badgeNumber.localeCompare(b.badgeNumber));

    return activeRoster.map((emp) => {
      let totalHours = 0;
      let monFriHours = 0;
      let saturdayHours = 0;
      let onTimeShifts = 0;
      let lateShifts = 0;
      let absencesOff = 0;
      let vacationDays = 0;
      let attendedShifts = 0;
      let evaluatedMonFri = 0;
      let latestNote = '';

      const dailyBlocks: DailyShiftEntry[] = [];
      const weekdayMap: EmployeeVisualMetric['weekdayMap'] = {
        1: { hours: 0, status: 'UNRECORDED' },
        2: { hours: 0, status: 'UNRECORDED' },
        3: { hours: 0, status: 'UNRECORDED' },
        4: { hours: 0, status: 'UNRECORDED' },
        5: { hours: 0, status: 'UNRECORDED' },
        6: { hours: 0, status: 'UNRECORDED' },
      };

      for (const d of periodDates) {
        const shift = shiftLookup.get(`${emp.id}_${d.date}`);
        const isPastOrToday = d.date <= todayDateStr;
        const isPlantActive = activePlantDates.has(d.date);

        if (shift?.notes && shift.notes !== 'Off' && shift.notes !== 'Sign In') {
          latestNote = shift.notes;
        }

        if (d.isSaturday) {
          // Saturday is optional bonus: working adds hours & punctuality; not working never penalizes attendance
          if (
            shift &&
            (shift.status === 'COMPLETED' ||
              shift.status === 'IN_PROGRESS' ||
              shift.status === 'LATE' ||
              shift.hoursWorked > 0)
          ) {
            const hrs = shift.hoursWorked || 0;
            totalHours += hrs;
            saturdayHours += hrs;
            attendedShifts++;
            const st = shift.status === 'LATE' ? 'LATE' : 'ON_TIME';
            if (st === 'LATE') lateShifts++;
            else onTimeShifts++;

            dailyBlocks.push({
              ...d,
              status: st,
              hours: hrs,
              note: shift.notes,
            });
            weekdayMap[6] = {
              hours: parseFloat((weekdayMap[6].hours + hrs).toFixed(1)),
              status: st,
              note: shift.notes,
            };
          }
        } else {
          // Monday to Friday mandatory schedule (5 days x 10h = 50h)
          if (!isPastOrToday || (!isPlantActive && !shift)) {
            continue;
          }

          const status: ShiftStatus = shift ? shift.status : 'OFF';
          const hrs = shift?.hoursWorked || 0;

          if (status === 'VACATION') {
            vacationDays++;
            dailyBlocks.push({
              ...d,
              status: 'VACATION',
              hours: 0,
              note: shift?.notes,
            });
            weekdayMap[d.dayOfWeek] = { hours: 0, status: 'VACATION', note: shift?.notes };
          } else if (status === 'OFF') {
            evaluatedMonFri++;
            absencesOff++;
            dailyBlocks.push({
              ...d,
              status: 'OFF',
              hours: 0,
              note: shift?.notes,
            });
            weekdayMap[d.dayOfWeek] = { hours: 0, status: 'OFF', note: shift?.notes };
          } else {
            evaluatedMonFri++;
            attendedShifts++;
            totalHours += hrs;
            monFriHours += hrs;
            const st = status === 'LATE' ? 'LATE' : 'ON_TIME';
            if (st === 'LATE') lateShifts++;
            else onTimeShifts++;

            dailyBlocks.push({
              ...d,
              status: st,
              hours: hrs,
              note: shift?.notes,
            });
            weekdayMap[d.dayOfWeek] = {
              hours: parseFloat((weekdayMap[d.dayOfWeek].hours + hrs).toFixed(1)),
              status: st,
              note: shift?.notes,
            };
          }
        }
      }

      // Split Monday-Friday hours into Base Regular (0-40h) and Mandatory Overtime (40-50h)
      const baseRegularHours = parseFloat(
        Math.min(BASE_REGULAR_WEEKLY_HOURS, monFriHours).toFixed(1)
      );
      const mandatoryOtHours = parseFloat(
        Math.max(
          0,
          Math.min(
            MANDATORY_WEEKLY_HOURS - BASE_REGULAR_WEEKLY_HOURS,
            monFriHours - BASE_REGULAR_WEEKLY_HOURS
          )
        ).toFixed(1)
      );
      const extraSatAndAbove50 = parseFloat(
        (saturdayHours + Math.max(0, monFriHours - MANDATORY_WEEKLY_HOURS)).toFixed(1)
      );

      const punctualityRate =
        attendedShifts > 0 ? Math.round((onTimeShifts / attendedShifts) * 100) : 100;
      const attendanceRate =
        evaluatedMonFri > 0
          ? Math.round(((evaluatedMonFri - absencesOff) / evaluatedMonFri) * 100)
          : 100;

      // Mandatory 50h completion percentage
      const mandatoryGoalPct = Math.min(
        100,
        Math.round((totalHours / MANDATORY_WEEKLY_HOURS) * 100)
      );

      const efficiencyScore = Math.round(attendanceRate * 0.55 + punctualityRate * 0.45);

      return {
        employeeId: emp.id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        employeeName: settings?.lastNameOrder
          ? `${emp.lastName} ${emp.firstName}`
          : `${emp.firstName} ${emp.lastName}`,
        badgeNumber: emp.badgeNumber,
        totalHours: parseFloat(totalHours.toFixed(1)),
        monFriHours: parseFloat(monFriHours.toFixed(1)),
        baseRegularHours,
        mandatoryOtHours,
        saturdayHours: extraSatAndAbove50,
        onTimeShifts,
        lateShifts,
        absencesOff,
        vacationDays,
        attendedShifts,
        punctualityRate,
        attendanceRate,
        mandatoryGoalPct,
        efficiencyScore,
        latestNote,
        dailyBlocks,
        weekdayMap,
      };
    });
  }, [employees, periodDates, shiftLookup, todayDateStr, activePlantDates, settings?.lastNameOrder]);

  // Currently selected single employee metric (null when viewing All Employees)
  const selectedEmpMetric = useMemo(() => {
    if (!selectedEmployeeId) return null;
    return employeeMetrics.find((m) => m.employeeId === selectedEmployeeId) || null;
  }, [employeeMetrics, selectedEmployeeId]);

  const displayedMetrics = useMemo(
    () => (selectedEmpMetric ? [selectedEmpMetric] : employeeMetrics),
    [selectedEmpMetric, employeeMetrics]
  );

  // Top 3 Winners across the entire roster
  const winners = useMemo(() => {
    if (employeeMetrics.length === 0) return null;

    const mostPunctual = [...employeeMetrics].sort(
      (a, b) =>
        b.punctualityRate - a.punctualityRate ||
        b.onTimeShifts - a.onTimeShifts ||
        b.totalHours - a.totalHours
    )[0];

    const leastAbsences = [...employeeMetrics].sort(
      (a, b) =>
        a.absencesOff - b.absencesOff ||
        b.attendanceRate - a.attendanceRate ||
        b.attendedShifts - a.attendedShifts
    )[0];

    const mostHours = [...employeeMetrics].sort(
      (a, b) => b.totalHours - a.totalHours || b.attendedShifts - a.attendedShifts
    )[0];

    return { mostPunctual, leastAbsences, mostHours };
  }, [employeeMetrics]);

  // Solid Pie Chart segments (adapts automatically to either All Employees or Single Employee)
  const pieChartData = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let off = 0;
    let vacation = 0;

    for (const m of displayedMetrics) {
      onTime += m.onTimeShifts;
      late += m.lateShifts;
      off += m.absencesOff;
      vacation += m.vacationDays;
    }

    const total = onTime + late + off + vacation;
    if (total === 0) {
      return {
        total: 0,
        segments: [
          {
            key: 'onTime',
            label: t('on_time'),
            count: 0,
            pct: 100,
            color: palette.cyan,
          },
        ],
      };
    }

    const rawSegments = [
      { key: 'onTime', label: t('on_time'), count: onTime, color: palette.cyan },
      { key: 'late', label: t('status_late'), count: late, color: palette.amber },
      { key: 'off', label: t('status_off'), count: off, color: palette.rose },
      { key: 'vacation', label: t('status_vacation'), count: vacation, color: palette.purple },
    ].filter((s) => s.count > 0);

    return {
      total,
      segments: rawSegments.map((s) => ({
        ...s,
        pct: Math.round((s.count / total) * 100),
      })),
    };
  }, [displayedMetrics, palette, t]);

  // Weekday labels (Mon – Sat) localized in the active language
  const localizedWeekdays = useMemo(() => {
    // 2026-10-19 is Monday, 2026-10-24 is Saturday
    return [19, 20, 21, 22, 23, 24].map((dayNum, idx) => {
      const d = new Date(2026, 9, dayNum, 12, 0, 0);
      return {
        dow: idx + 1,
        label: d.toLocaleDateString(localeTag, { weekday: 'short' }),
      };
    });
  }, [localeTag]);

  // Daily Trend Data (Monday through Saturday)
  const weekdayTrend = useMemo(() => {
    return localizedWeekdays.map(({ dow, label }) => {
      const matchingDates = periodDates.filter((d) => d.dayOfWeek === dow);
      let onTimeCount = 0;
      let lateCount = 0;
      let totalHoursDay = 0;

      for (const d of matchingDates) {
        for (const m of displayedMetrics) {
          const shift = shiftLookup.get(`${m.employeeId}_${d.date}`);
          if (
            shift &&
            (shift.status === 'COMPLETED' ||
              shift.status === 'IN_PROGRESS' ||
              shift.status === 'LATE')
          ) {
            totalHoursDay += shift.hoursWorked || 0;
            if (shift.status === 'LATE') {
              lateCount++;
            } else {
              onTimeCount++;
            }
          }
        }
      }

      return {
        dow,
        label,
        onTimeCount,
        lateCount,
        totalAttended: onTimeCount + lateCount,
        totalHoursDay: parseFloat(totalHoursDay.toFixed(1)),
      };
    });
  }, [localizedWeekdays, periodDates, displayedMetrics, shiftLookup]);

  // CSV Export handler
  const handleExportCsv = () => {
    const headers = [
      'Badge',
      'Employee',
      'Efficiency (%)',
      'Punctuality (%)',
      'Attendance Mon-Fri (%)',
      'Regular Hours (0-40h)',
      'Mandatory OT (40-50h)',
      'Sat / Extra Hours',
      'Total Worked Hours (50h Goal)',
      'On-Time Shifts',
      'Late Shifts',
      'Absences (Mon-Fri)',
      'Notes',
    ];
    const rows = displayedMetrics.map((m) => [
      `"${m.badgeNumber}"`,
      `"${m.employeeName}"`,
      m.efficiencyScore,
      m.punctualityRate,
      m.attendanceRate,
      m.baseRegularHours.toFixed(1),
      m.mandatoryOtHours.toFixed(1),
      m.saturdayHours.toFixed(1),
      m.totalHours.toFixed(1),
      m.onTimeShifts,
      m.lateShifts,
      m.absencesOff,
      `"${(m.latestNote || '').replace(/"/g, '""')}"`,
    ]);

    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `efficiency_charts_${activePeriod.startDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Max hours for scaling Vertical Column Chart (minimum 60h scale so the 50h mandatory goal line is clearly visible)
  const maxEmployeeHours = useMemo(() => {
    const maxVal = Math.max(...employeeMetrics.map((m) => m.totalHours), MANDATORY_WEEKLY_HOURS);
    return Math.max(60, Math.ceil(maxVal / 10) * 10);
  }, [employeeMetrics]);

  // Active employee for note footer preview
  const activeInspectEmp = useMemo(() => {
    if (selectedEmpMetric) return selectedEmpMetric;
    if (hoveredEmpId) {
      return employeeMetrics.find((m) => m.employeeId === hoveredEmpId) || null;
    }
    return null;
  }, [selectedEmpMetric, hoveredEmpId, employeeMetrics]);

  // Comparative Branch Breakdown for Corporate HQ Administrators
  const branchComparison = useMemo(() => {
    if (lockedBranchId || branches.length === 0) return [];

    return branches
      .filter((b) => b.isActive)
      .map((branch) => {
        const branchEmps = employees.filter((e) => e.isActive && e.homeBranchId === branch.id);
        const branchShifts = shifts.filter(
          (s) =>
            s.branchId === branch.id &&
            s.date >= activePeriod.startDate &&
            s.date <= activePeriod.endDate
        );

        let totalHrs = 0;
        let attended = 0;
        let late = 0;

        for (const s of branchShifts) {
          totalHrs += s.hoursWorked || 0;
          if (s.status !== 'OFF' && s.status !== 'VACATION') {
            attended++;
            if (s.status === 'LATE') late++;
          }
        }

        const onTimeRate = attended > 0 ? Math.round(((attended - late) / attended) * 100) : 100;

        return {
          branch,
          activeStaff: branchEmps.length,
          totalHours: parseFloat(totalHrs.toFixed(1)),
          attendedShifts: attended,
          lateShifts: late,
          onTimeRate,
        };
      })
      .sort((a, b) => b.totalHours - a.totalHours || b.activeStaff - a.activeStaff);
  }, [branches, employees, shifts, activePeriod, lockedBranchId]);

  return (
    <div className="space-y-6">
      {/* Corporate Multi-Branch Comparison Strip (Hidden for Branch-Scoped Managers) */}
      {!lockedBranchId && branchComparison.length > 0 && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border ${
            isDark
              ? 'bg-[#1D2124] border-[#2E343B] text-white'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-[#B50141] dark:text-[#E90152]" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider">
                SURESTAFF Multi-Branch Comparison ({activePeriod.label})
              </h3>
            </div>
            <span className={`text-[11px] font-semibold ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
              Corporate HQ Overview
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {branchComparison.map((item) => (
              <div
                key={item.branch.id}
                className={`p-3.5 rounded-xl border transition-colors ${
                  isDark
                    ? 'bg-[#14171A] border-[#2E343B]'
                    : 'bg-[#F8F8F9] border-neutral-200/90'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] border border-[#B50141]/30">
                    {item.branch.code}
                  </span>
                  <span
                    className={`text-[11px] font-bold ${
                      item.onTimeRate >= 90
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : item.onTimeRate >= 75
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.onTimeRate}% On-Time
                  </span>
                </div>
                <div className="text-sm font-extrabold truncate">{item.branch.name}</div>
                <div className="mt-2 flex items-baseline justify-between text-xs">
                  <span className="font-extrabold text-[#2E799E] dark:text-[#4BA3CC]">
                    {item.totalHours.toFixed(1)} hrs
                  </span>
                  <span className={`text-[11px] font-semibold ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                    {item.activeStaff} staff · {item.lateShifts} late
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Visual Filter Bar */}
      <div
        className={`p-3.5 sm:p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
          isDark
            ? 'bg-slate-800 border-slate-700 text-white'
            : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
        }`}
      >
        {/* Period Pills + Mandatory 50h Badge */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            className={`inline-flex p-1 rounded-xl border ${
              isDark ? 'bg-slate-900/60 border-slate-700' : 'bg-slate-100 border-slate-200'
            }`}
          >
            {(
              [
                { id: 'week', label: t('period_this_week') },
                { id: 'month', label: t('period_this_month') },
                { id: 'last30', label: t('period_last_30_days') },
              ] as Array<{ id: PeriodMode; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriodMode(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  periodMode === p.id
                    ? isDark
                      ? 'bg-slate-800 text-sky-400 border border-slate-700 shadow-xs'
                      : 'bg-white text-sky-700 shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {periodMode === 'week' && (
            <div className="flex items-center space-x-1">
              <button
                onClick={() => setReferenceWeekDate((prev) => stepLocalDate(prev, -7))}
                className={`p-1.5 rounded-lg border ${
                  isDark
                    ? 'border-slate-700 bg-slate-700/80 hover:bg-slate-600 text-slate-200'
                    : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-extrabold">{activePeriod.label}</span>
              <button
                onClick={() => setReferenceWeekDate((prev) => stepLocalDate(prev, 7))}
                className={`p-1.5 rounded-lg border ${
                  isDark
                    ? 'border-slate-700 bg-slate-700/80 hover:bg-slate-600 text-slate-200'
                    : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mandatory 50h Schedule Pill */}
          <span
            className={`hidden xl:inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
              isDark
                ? 'bg-teal-950/60 border-teal-800/70 text-teal-300'
                : 'bg-teal-50 border-teal-200 text-teal-800'
            }`}
          >
            {t('mandatory_50h_label')}
          </span>
        </div>

        {/* Employee Selector, Quick Reset to All Employees, & CSV Export */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {selectedEmpMetric && (
            <button
              type="button"
              onClick={() => setSelectedEmployeeId(null)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                isDark
                  ? 'bg-sky-950/70 border-sky-700 text-sky-300 hover:bg-sky-900/70'
                  : 'bg-sky-50 border-sky-300 text-sky-700 hover:bg-sky-100'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t('back_to_all_employees')}</span>
            </button>
          )}

          <select
            value={selectedEmployeeId || ''}
            onChange={(e) =>
              setSelectedEmployeeId(e.target.value ? Number(e.target.value) : null)
            }
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border focus:outline-none focus:ring-2 focus:ring-sky-500 ${
              isDark
                ? 'bg-slate-700 border-slate-600 text-white'
                : 'bg-slate-50 border-slate-300 text-slate-800'
            }`}
          >
            <option value="">{t('all_employees')} (001–013)</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                #{emp.badgeNumber} — {settings?.lastNameOrder ? `${emp.lastName} ${emp.firstName}` : `${emp.firstName} ${emp.lastName}`}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportCsv}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TOP 3 RING CARDS: Adapts to Single Employee vs. All Employees Leaders */}
      {/* ===================================================================== */}
      {selectedEmpMetric ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Personal Card 1: Employee On-Time Punctuality */}
          <div
            className={`p-5 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div className="min-w-0">
              <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-sky-500 uppercase tracking-wider">
                <Award className="w-4 h-4" />
                <span>{t('on_time_rate')}</span>
              </div>
              <h4 className="text-lg font-extrabold mt-1 truncate">
                {selectedEmpMetric.employeeName}
              </h4>
              <span
                className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                  isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                }`}
              >
                #{selectedEmpMetric.badgeNumber} • {selectedEmpMetric.onTimeShifts} {t('on_time')} /{' '}
                {selectedEmpMetric.lateShifts} {t('status_late')}
              </span>
            </div>
            <CircularRingGauge
              percentage={selectedEmpMetric.punctualityRate}
              colorHex={palette.cyan}
              trackHex={palette.gridLine}
              label={`${selectedEmpMetric.punctualityRate}%`}
            />
          </div>

          {/* Personal Card 2: Employee Mon–Fri Attendance */}
          <div
            className={`p-5 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div className="min-w-0">
              <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-lime-600 dark:text-lime-400 uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {t('attendance_rate')} ({t('mon_fri_short')})
                </span>
              </div>
              <h4 className="text-lg font-extrabold mt-1 truncate">
                {selectedEmpMetric.absencesOff === 0
                  ? `0 ${t('status_off')}`
                  : `${selectedEmpMetric.absencesOff} ${t('status_off')}`}
              </h4>
              <span
                className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                  isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {selectedEmpMetric.attendedShifts} {t('completed_shifts')}
              </span>
            </div>
            <CircularRingGauge
              percentage={selectedEmpMetric.attendanceRate}
              colorHex={palette.lime}
              trackHex={palette.gridLine}
              label={`${selectedEmpMetric.attendanceRate}%`}
            />
          </div>

          {/* Personal Card 3: Employee Mandatory 50h Schedule Progress */}
          <div
            className={`p-5 rounded-2xl border flex items-center justify-between gap-4 ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
            }`}
          >
            <div className="min-w-0">
              <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                <Clock className="w-4 h-4" />
                <span>{t('mandatory_goal_50h')}</span>
              </div>
              <h4 className="text-lg font-extrabold mt-1 truncate">
                {selectedEmpMetric.totalHours}h / {MANDATORY_WEEKLY_HOURS}h
              </h4>
              <span
                className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                  isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {selectedEmpMetric.baseRegularHours}h {t('reg_short')} + {selectedEmpMetric.mandatoryOtHours}h {t('ot_short')}
              </span>
            </div>
            <CircularRingGauge
              percentage={selectedEmpMetric.mandatoryGoalPct}
              colorHex={palette.teal}
              trackHex={palette.gridLine}
              label={`${selectedEmpMetric.mandatoryGoalPct}%`}
            />
          </div>
        </div>
      ) : (
        winners && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Winner 1: Most Punctual */}
            <div
              onClick={() => setSelectedEmployeeId(winners.mostPunctual.employeeId)}
              className={`p-5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-4 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:border-sky-500/60 text-white'
                  : 'bg-white border-slate-200/90 hover:border-sky-400 text-slate-900 shadow-sm'
              }`}
            >
              <div className="min-w-0">
                <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-sky-500 uppercase tracking-wider">
                  <Award className="w-4 h-4" />
                  <span>{t('top_punctual')}</span>
                </div>
                <h4 className="text-lg font-extrabold mt-1 truncate">
                  {winners.mostPunctual.employeeName}
                </h4>
                <span
                  className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                    isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t('badge_short')} #{winners.mostPunctual.badgeNumber}
                </span>
              </div>
              <CircularRingGauge
                percentage={winners.mostPunctual.punctualityRate}
                colorHex={palette.cyan}
                trackHex={palette.gridLine}
                label={`${winners.mostPunctual.punctualityRate}%`}
              />
            </div>

            {/* Winner 2: Least Absences (Mon–Fri) */}
            <div
              onClick={() => setSelectedEmployeeId(winners.leastAbsences.employeeId)}
              className={`p-5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-4 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:border-lime-500/60 text-white'
                  : 'bg-white border-slate-200/90 hover:border-lime-500 text-slate-900 shadow-sm'
              }`}
            >
              <div className="min-w-0">
                <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-lime-600 dark:text-lime-400 uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t('least_absences')}</span>
                </div>
                <h4 className="text-lg font-extrabold mt-1 truncate">
                  {winners.leastAbsences.employeeName}
                </h4>
                <span
                  className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                    isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t('badge_short')} #{winners.leastAbsences.badgeNumber} • {winners.leastAbsences.absencesOff}{' '}
                  {t('status_off')}
                </span>
              </div>
              <CircularRingGauge
                percentage={winners.leastAbsences.attendanceRate}
                colorHex={palette.lime}
                trackHex={palette.gridLine}
                label={`${winners.leastAbsences.attendanceRate}%`}
              />
            </div>

            {/* Winner 3: Most Hours Worked (Out of 50h Mandatory Schedule) */}
            <div
              onClick={() => setSelectedEmployeeId(winners.mostHours.employeeId)}
              className={`p-5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between gap-4 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 hover:border-teal-500/60 text-white'
                  : 'bg-white border-slate-200/90 hover:border-teal-500 text-slate-900 shadow-sm'
              }`}
            >
              <div className="min-w-0">
                <div className="inline-flex items-center space-x-1.5 text-xs font-extrabold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                  <Clock className="w-4 h-4" />
                  <span>{t('most_hours_worked')}</span>
                </div>
                <h4 className="text-lg font-extrabold mt-1 truncate">
                  {winners.mostHours.employeeName}
                </h4>
                <span
                  className={`inline-block mt-1 font-mono text-xs px-2 py-0.5 rounded-md font-bold ${
                    isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {t('badge_short')} #{winners.mostHours.badgeNumber} • {winners.mostHours.totalHours}h /{' '}
                  {MANDATORY_WEEKLY_HOURS}h
                </span>
              </div>
              <CircularRingGauge
                percentage={winners.mostHours.mandatoryGoalPct}
                colorHex={palette.teal}
                trackHex={palette.gridLine}
                label={`${winners.mostHours.totalHours}h`}
              />
            </div>
          </div>
        )
      )}

      {/* ===================================================================== */}
      {/* MAIN 2x2 INFOGRAPHIC CHART GRID                                       */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* CHART 1 (7 Cols):
            - If Single Employee Selected: Exclusive Daily Worked Hours Column Chart (Mon – Sat)
            - If All Employees Selected: 13-Employee Worked Hours Column Chart with 50h Mandatory Goal Line
        */}
        <div
          className={`lg:col-span-7 p-6 rounded-2xl border flex flex-col justify-between ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          {selectedEmpMetric ? (
            /* SINGLE EMPLOYEE EXCLUSIVE CHART 1: Daily Hours (Mon - Sat) */
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  #{selectedEmpMetric.badgeNumber} {selectedEmpMetric.employeeName} —{' '}
                  {t('daily_hours_breakdown')}
                </h3>
                <div className="flex items-center space-x-3 text-xs font-bold">
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.cyan }}
                    />
                    <span>{t('on_time')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.amber }}
                    />
                    <span>{t('status_late')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.lime }}
                    />
                    <span>{t('sat_extra_short')}</span>
                  </span>
                </div>
              </div>

              <div className="w-full">
                <svg viewBox="0 0 600 240" className="w-full h-60 select-none overflow-visible">
                  {/* Horizontal Gridlines (0h, 4h, 8h, 10h Daily Goal, 12h) */}
                  {[0, 4, 8, 10, 12].map((hrVal) => {
                    const y = 195 - (hrVal / 12) * 160;
                    const isGoal10h = hrVal === DAILY_MANDATORY_HOURS;
                    return (
                      <g key={hrVal}>
                        <line
                          x1="44"
                          y1={y}
                          x2="575"
                          y2={y}
                          stroke={isGoal10h ? palette.teal : palette.gridLine}
                          strokeWidth={isGoal10h ? '1.5' : '1'}
                          strokeDasharray={hrVal === 0 ? undefined : '4 4'}
                        />
                        <text
                          x="36"
                          y={y + 4}
                          textAnchor="end"
                          fill={isGoal10h ? palette.teal : palette.axisText}
                          fontSize="11"
                          fontWeight="800"
                        >
                          {hrVal}h
                        </text>
                      </g>
                    );
                  })}

                  {/* 6 Daily Columns (Mon through Sat) for this Employee */}
                  {localizedWeekdays.map(({ dow, label }, idx) => {
                    const dayRecord = selectedEmpMetric.weekdayMap[dow] || {
                      hours: 0,
                      status: 'UNRECORDED',
                    };
                    const slotWidth = 520 / 6;
                    const centerX = 52 + idx * slotWidth + slotWidth / 2;
                    const barWidth = 42;
                    const barHeight = Math.min(160, (dayRecord.hours / 12) * 160);

                    let barColor = palette.cyan;
                    if (dow === 6) barColor = palette.lime;
                    else if (dayRecord.status === 'LATE') barColor = palette.amber;
                    else if (dayRecord.status === 'OFF') barColor = palette.rose;

                    return (
                      <g key={dow}>
                        {/* Base placeholder */}
                        <rect
                          x={centerX - barWidth / 2}
                          y={189}
                          width={barWidth}
                          height={6}
                          rx={3}
                          fill={dayRecord.status === 'OFF' ? palette.rose : palette.gridLine}
                          opacity={dayRecord.status === 'OFF' ? 0.75 : 0.45}
                        />
                        {barHeight > 0 && (
                          <rect
                            x={centerX - barWidth / 2}
                            y={195 - barHeight}
                            width={barWidth}
                            height={barHeight}
                            rx={5}
                            fill={barColor}
                          >
                            <title>{`${label}: ${dayRecord.hours}h (${dayRecord.status})`}</title>
                          </rect>
                        )}
                        <text
                          x={centerX}
                          y={barHeight > 0 ? Math.max(18, 195 - barHeight - 8) : 182}
                          textAnchor="middle"
                          fill={isDark ? '#E2E8F0' : '#0F172A'}
                          fontSize="11"
                          fontWeight="800"
                        >
                          {dayRecord.hours > 0
                            ? `${dayRecord.hours}h`
                            : dayRecord.status === 'OFF'
                            ? t('status_off')
                            : '--'}
                        </text>
                        <text
                          x={centerX}
                          y={218}
                          textAnchor="middle"
                          fill={dow === 6 ? palette.lime : palette.axisText}
                          fontSize="12"
                          fontWeight="800"
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </>
          ) : (
            /* ALL EMPLOYEES COMPARATIVE CHART 1: 13-Employee Columns + 50h Mandatory Line */
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {t('hours_worked')} (001 – 013)
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.cyan }}
                    />
                    <span>{t('regular_hours')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.teal }}
                    />
                    <span>{t('mandatory_ot_short')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5">
                    <span
                      className="w-3 h-3 rounded-xs"
                      style={{ backgroundColor: palette.lime }}
                    />
                    <span>{t('sat_extra_short')}</span>
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 680 250"
                  className="w-full h-60 min-w-[520px] select-none overflow-visible"
                >
                  {/* Horizontal Y-Axis Gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = 200 - ratio * 165;
                    const val = Math.round(ratio * maxEmployeeHours);
                    return (
                      <g key={idx}>
                        <line
                          x1="42"
                          y1={y}
                          x2="665"
                          y2={y}
                          stroke={palette.gridLine}
                          strokeWidth="1"
                          strokeDasharray={ratio === 0 ? undefined : '4 4'}
                        />
                        <text
                          x="34"
                          y={y + 4}
                          textAnchor="end"
                          fill={palette.axisText}
                          fontSize="11"
                          fontWeight="700"
                        >
                          {val}h
                        </text>
                      </g>
                    );
                  })}

                  {/* 50h Mandatory Weekly Goal Line */}
                  {(() => {
                    const y50 = 200 - (MANDATORY_WEEKLY_HOURS / maxEmployeeHours) * 165;
                    return (
                      <g>
                        <line
                          x1="42"
                          y1={y50}
                          x2="665"
                          y2={y50}
                          stroke={palette.teal}
                          strokeWidth="1.5"
                          strokeDasharray="6 3"
                        />
                        <text
                          x="663"
                          y={y50 - 5}
                          textAnchor="end"
                          fill={palette.teal}
                          fontSize="10"
                          fontWeight="800"
                        >
                          {t('goal_50h_short')}
                        </text>
                      </g>
                    );
                  })()}

                  {/* Vertical Bars per Employee (40h Base + 10h Mandatory OT + Sat Extra) */}
                  {employeeMetrics.map((m, i) => {
                    const slotWidth = 615 / Math.max(employeeMetrics.length, 1);
                    const centerX = 48 + i * slotWidth + slotWidth / 2;
                    const barWidth = Math.min(22, slotWidth * 0.58);

                    const baseHeight = (m.baseRegularHours / maxEmployeeHours) * 165;
                    const otHeight = (m.mandatoryOtHours / maxEmployeeHours) * 165;
                    const satHeight = (m.saturdayHours / maxEmployeeHours) * 165;
                    const totalHeight = baseHeight + otHeight + satHeight;

                    const isHovered = hoveredEmpId === m.employeeId;

                    return (
                      <g
                        key={m.employeeId}
                        className="cursor-pointer transition-opacity"
                        onMouseEnter={() => setHoveredEmpId(m.employeeId)}
                        onMouseLeave={() => setHoveredEmpId(null)}
                        onClick={() => setSelectedEmployeeId(m.employeeId)}
                      >
                        {/* Base placeholder */}
                        <rect
                          x={centerX - barWidth / 2}
                          y={194}
                          width={barWidth}
                          height={6}
                          rx={3}
                          fill={palette.gridLine}
                          opacity={0.45}
                        />

                        {/* 0–40h Base Regular Hours (Cyan) */}
                        {baseHeight > 0 && (
                          <rect
                            x={centerX - barWidth / 2}
                            y={200 - baseHeight}
                            width={barWidth}
                            height={baseHeight}
                            rx={3}
                            fill={palette.cyan}
                          />
                        )}

                        {/* 40–50h Mandatory Overtime Hours (Teal) */}
                        {otHeight > 0 && (
                          <rect
                            x={centerX - barWidth / 2}
                            y={200 - (baseHeight + otHeight)}
                            width={barWidth}
                            height={otHeight}
                            rx={2}
                            fill={palette.teal}
                          />
                        )}

                        {/* Saturday / Extra Hours >50h (Lime) */}
                        {satHeight > 0 && (
                          <rect
                            x={centerX - barWidth / 2}
                            y={200 - totalHeight}
                            width={barWidth}
                            height={satHeight}
                            rx={2}
                            fill={palette.lime}
                          />
                        )}

                        {/* Total hours label on top */}
                        {m.totalHours > 0 && (
                          <text
                            x={centerX}
                            y={Math.max(18, 200 - totalHeight - 7)}
                            textAnchor="middle"
                            fill={isDark ? '#E2E8F0' : '#0F172A'}
                            fontSize="10"
                            fontWeight="800"
                          >
                            {m.totalHours}h
                          </text>
                        )}

                        {/* Employee Badge & First Name */}
                        <text
                          x={centerX}
                          y={218}
                          textAnchor="middle"
                          fill={
                            isHovered ? palette.cyan : isDark ? '#CBD5E1' : '#334155'
                          }
                          fontSize="10"
                          fontWeight="800"
                        >
                          {m.badgeNumber}
                        </text>
                        <text
                          x={centerX}
                          y={232}
                          textAnchor="middle"
                          fill={palette.axisText}
                          fontSize="9"
                          fontWeight="600"
                        >
                          {m.firstName.slice(0, 6)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Smooth Efficiency Trend Line Overlay */}
                  {employeeMetrics.length > 1 && (
                    <>
                      <polyline
                        fill="none"
                        stroke={palette.lime}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={employeeMetrics
                          .map((m, i) => {
                            const slotWidth = 615 / employeeMetrics.length;
                            const cx = 48 + i * slotWidth + slotWidth / 2;
                            const cy = 200 - (m.efficiencyScore / 100) * 165;
                            return `${cx},${cy}`;
                          })
                          .join(' ')}
                      />
                      {employeeMetrics.map((m, i) => {
                        const slotWidth = 615 / employeeMetrics.length;
                        const cx = 48 + i * slotWidth + slotWidth / 2;
                        const cy = 200 - (m.efficiencyScore / 100) * 165;
                        return (
                          <circle
                            key={`pt-${m.employeeId}`}
                            cx={cx}
                            cy={cy}
                            r="4"
                            fill={isDark ? '#0F172A' : '#FFFFFF'}
                            stroke={palette.lime}
                            strokeWidth="2.5"
                          >
                            <title>{`${m.employeeName}: ${m.efficiencyScore}%`}</title>
                          </circle>
                        );
                      })}
                    </>
                  )}
                </svg>
              </div>
            </>
          )}
        </div>

        {/* CHART 2 (5 Cols): Solid Pie Chart — On-Time Rate & Attendance Rate */}
        <div
          className={`lg:col-span-5 p-6 rounded-2xl border flex flex-col justify-between ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              {t('on_time_rate')} & {t('attendance_rate')}
            </h3>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {t('mon_fri_short')}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-around gap-4 my-auto py-2">
            {/* Solid SVG Pie Chart */}
            <SolidPieChart segments={pieChartData.segments} isDark={isDark} />

            {/* Clean Visual Percentage Callout Legend */}
            <div className="space-y-3 w-full sm:w-auto min-w-[155px]">
              {[
                {
                  label: t('on_time'),
                  count: displayedMetrics.reduce((a, m) => a + m.onTimeShifts, 0),
                  color: palette.cyan,
                },
                {
                  label: t('status_late'),
                  count: displayedMetrics.reduce((a, m) => a + m.lateShifts, 0),
                  color: palette.amber,
                },
                {
                  label: t('absences_off'),
                  count: displayedMetrics.reduce((a, m) => a + m.absencesOff, 0),
                  color: palette.rose,
                },
                {
                  label: t('status_vacation'),
                  count: displayedMetrics.reduce((a, m) => a + m.vacationDays, 0),
                  color: palette.purple,
                },
              ].map((item) => {
                const total = Math.max(pieChartData.total, 1);
                const pct =
                  pieChartData.total === 0 && item.label === t('on_time')
                    ? 100
                    : Math.round((item.count / total) * 100);

                return (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-2">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-xs font-bold">{item.label}</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-sm font-extrabold" style={{ color: item.color }}>
                        {pct}%
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        ({item.count})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* CHART 3 (7 Cols):
            - If Single Employee Selected: Exclusive 50h Mandatory Progress Breakdown & Daily Shift Blocks
            - If All Employees Selected: Segmented Block Towers for all 13 Employees
        */}
        <div
          className={`lg:col-span-7 p-6 rounded-2xl border flex flex-col justify-between ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          {selectedEmpMetric ? (
            /* SINGLE EMPLOYEE EXCLUSIVE CHART 3: 50h Mandatory Progress Bar & Daily Shift Cards */
            <div className="space-y-5 my-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {t('mandatory_50h_label')}
                </h3>
                <span className="text-sm font-extrabold" style={{ color: palette.teal }}>
                  {selectedEmpMetric.totalHours}h / {MANDATORY_WEEKLY_HOURS}h (
                  {selectedEmpMetric.mandatoryGoalPct}%)
                </span>
              </div>

              {/* 3-Segment Horizontal Progress Bar (40h Base + 10h Mandatory OT + Sat Extra) */}
              <div className="space-y-2">
                <div
                  className={`w-full h-6 rounded-xl overflow-hidden flex border ${
                    isDark ? 'bg-slate-900/70 border-slate-700' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  {selectedEmpMetric.baseRegularHours > 0 && (
                    <div
                      style={{
                        width: `${Math.min(
                          80,
                          (selectedEmpMetric.baseRegularHours / MANDATORY_WEEKLY_HOURS) * 100
                        )}%`,
                        backgroundColor: palette.cyan,
                      }}
                      className="h-full flex items-center justify-center text-[10px] font-extrabold text-white transition-all duration-500"
                    >
                      {selectedEmpMetric.baseRegularHours}h {t('reg_short')}
                    </div>
                  )}
                  {selectedEmpMetric.mandatoryOtHours > 0 && (
                    <div
                      style={{
                        width: `${Math.min(
                          20,
                          (selectedEmpMetric.mandatoryOtHours / MANDATORY_WEEKLY_HOURS) * 100
                        )}%`,
                        backgroundColor: palette.teal,
                      }}
                      className="h-full flex items-center justify-center text-[10px] font-extrabold text-white transition-all duration-500"
                    >
                      +{selectedEmpMetric.mandatoryOtHours}h {t('ot_short')}
                    </div>
                  )}
                  {selectedEmpMetric.saturdayHours > 0 && (
                    <div
                      style={{
                        width: '15%',
                        backgroundColor: palette.lime,
                      }}
                      className="h-full flex items-center justify-center text-[10px] font-extrabold text-slate-900 transition-all duration-500"
                    >
                      +{selectedEmpMetric.saturdayHours}h {t('sat_short')}
                    </div>
                  )}
                </div>

                <div className="flex justify-between text-[11px] font-bold opacity-75">
                  <span>0h</span>
                  <span>40h ({t('regular_hours')})</span>
                  <span>50h ({t('mandatory_goal_50h')})</span>
                </div>
              </div>

              {/* 6 Visual Day Status Blocks (Mon – Sat) for the Selected Employee */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-2">
                {localizedWeekdays.map(({ dow, label }) => {
                  const rec = selectedEmpMetric.weekdayMap[dow] || {
                    hours: 0,
                    status: 'UNRECORDED',
                  };
                  let borderCol = palette.gridLine;
                  let badgeBg = isDark ? 'bg-slate-900/50' : 'bg-slate-50';
                  let statusText = '--';

                  if (rec.status === 'ON_TIME') {
                    borderCol = dow === 6 ? palette.lime : palette.cyan;
                    badgeBg = isDark ? 'bg-sky-950/40' : 'bg-sky-50/80';
                    statusText = t('on_time');
                  } else if (rec.status === 'LATE') {
                    borderCol = palette.amber;
                    badgeBg = isDark ? 'bg-amber-950/40' : 'bg-amber-50/80';
                    statusText = t('status_late');
                  } else if (rec.status === 'OFF') {
                    borderCol = palette.rose;
                    badgeBg = isDark ? 'bg-rose-950/40' : 'bg-rose-50/80';
                    statusText = t('status_off');
                  } else if (rec.status === 'VACATION') {
                    borderCol = palette.purple;
                    badgeBg = isDark ? 'bg-purple-950/40' : 'bg-purple-50/80';
                    statusText = t('status_vacation');
                  }

                  return (
                    <div
                      key={dow}
                      style={{ borderColor: borderCol }}
                      className={`p-3 rounded-xl border-2 text-center ${badgeBg}`}
                    >
                      <div className="text-xs font-extrabold">{label}</div>
                      <div className="text-base font-extrabold mt-1">
                        {rec.hours > 0 ? `${rec.hours}h` : '--'}
                      </div>
                      <div className="text-[10px] font-bold opacity-80 mt-0.5 truncate">
                        {statusText}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ALL EMPLOYEES CHART 3: Segmented Block Towers (001 – 013) */
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  {t('attendance_rate')} & {t('on_time_shifts')} (001 – 013)
                </h3>
                <div className="flex items-center space-x-3 text-xs font-bold">
                  <span className="inline-flex items-center space-x-1">
                    <span
                      className="w-3 h-2.5 rounded-xs"
                      style={{ backgroundColor: palette.cyan }}
                    />
                    <span>{t('on_time')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <span
                      className="w-3 h-2.5 rounded-xs"
                      style={{ backgroundColor: palette.amber }}
                    />
                    <span>{t('status_late')}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <span
                      className="w-3 h-2.5 rounded-xs"
                      style={{ backgroundColor: palette.rose }}
                    />
                    <span>{t('status_off')}</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-2 items-end h-44 pt-4 px-2 border-b border-slate-200 dark:border-slate-700">
                {employeeMetrics.map((m) => {
                  const blocks =
                    m.dailyBlocks.length > 0
                      ? m.dailyBlocks.slice(-6)
                      : [
                          {
                            date: todayDateStr,
                            dayOfWeek: 1,
                            isSaturday: false,
                            weekdayShort: t('mon_fri_short'),
                            shortLabel: '',
                            status: 'ON_TIME' as const,
                            hours: 0,
                          },
                        ];

                  return (
                    <div
                      key={m.employeeId}
                      onMouseEnter={() => setHoveredEmpId(m.employeeId)}
                      onMouseLeave={() => setHoveredEmpId(null)}
                      onClick={() => setSelectedEmployeeId(m.employeeId)}
                      className="flex flex-col items-center justify-end h-full cursor-pointer group"
                    >
                      <span
                        className={`text-[10px] font-extrabold mb-1.5 ${
                          m.absencesOff === 0 && m.lateShifts === 0
                            ? 'text-sky-500'
                            : m.absencesOff > 0
                            ? 'text-rose-500'
                            : 'text-amber-500'
                        }`}
                      >
                        {m.attendanceRate}%
                      </span>

                      <div className="w-full max-w-[30px] flex flex-col-reverse gap-1">
                        {blocks.map((blk, bIdx) => {
                          let bg = palette.cyan;
                          if (blk.status === 'LATE') bg = palette.amber;
                          else if (blk.status === 'OFF') bg = palette.rose;
                          else if (blk.status === 'VACATION') bg = palette.purple;

                          return (
                            <div
                              key={bIdx}
                              style={{
                                backgroundColor: bg,
                                opacity: m.dailyBlocks.length === 0 ? 0.35 : 1,
                              }}
                              title={`${m.employeeName} (${blk.weekdayShort}): ${blk.status}${
                                blk.note ? ` — ${blk.note}` : ''
                              }`}
                              className="w-full h-4 rounded-xs transition-transform group-hover:scale-105"
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-2 pt-2 px-2 text-center">
                {employeeMetrics.map((m) => (
                  <div key={m.employeeId} className="truncate">
                    <div className="text-[10px] font-extrabold font-mono">{m.badgeNumber}</div>
                    <div
                      className={`text-[9px] font-semibold truncate ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {m.firstName}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* CHART 4 (5 Cols): Smooth Area & Line Chart — Mon – Sat (Sundays Excluded) + Shift Notes */}
        <div
          className={`lg:col-span-5 p-6 rounded-2xl border flex flex-col justify-between ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              {t('mon_sat_short')} ({t('on_time')} vs {t('status_late')})
            </h3>
            <span className="text-[11px] font-bold text-lime-600 dark:text-lime-400">
              {t('sundays_excluded')}
            </span>
          </div>

          <div className="w-full">
            <svg viewBox="0 0 360 190" className="w-full h-48 select-none overflow-visible">
              {[0, 0.5, 1].map((r, idx) => {
                const y = 155 - r * 125;
                return (
                  <line
                    key={idx}
                    x1="24"
                    y1={y}
                    x2="340"
                    y2={y}
                    stroke={palette.gridLine}
                    strokeWidth="1"
                    strokeDasharray={r === 0 ? undefined : '4 4'}
                  />
                );
              })}

              {(() => {
                const maxDayCount = Math.max(
                  ...weekdayTrend.map((d) => d.totalAttended),
                  selectedEmpMetric ? 1 : employees.length || 13
                );

                const onTimeCoords = weekdayTrend.map((d, idx) => {
                  const x = 35 + idx * 58;
                  const y = 155 - (d.onTimeCount / maxDayCount) * 125;
                  return { x, y, val: d.onTimeCount, label: d.label };
                });

                const lateCoords = weekdayTrend.map((d, idx) => {
                  const x = 35 + idx * 58;
                  const y = 155 - (d.lateCount / maxDayCount) * 125;
                  return { x, y, val: d.lateCount, label: d.label };
                });

                const onTimeAreaPoints = [
                  `35,155`,
                  ...onTimeCoords.map((p) => `${p.x},${p.y}`),
                  `${onTimeCoords[onTimeCoords.length - 1].x},155`,
                ].join(' ');

                return (
                  <>
                    <polygon
                      points={onTimeAreaPoints}
                      fill={palette.cyan}
                      fillOpacity={isDark ? 0.25 : 0.18}
                    />

                    <polyline
                      fill="none"
                      stroke={palette.cyan}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={onTimeCoords.map((p) => `${p.x},${p.y}`).join(' ')}
                    />

                    <polyline
                      fill="none"
                      stroke={palette.amber}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={lateCoords.map((p) => `${p.x},${p.y}`).join(' ')}
                    />

                    {onTimeCoords.map((p, idx) => (
                      <g key={p.label}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="4.5"
                          fill={isDark ? '#0F172A' : '#FFFFFF'}
                          stroke={palette.cyan}
                          strokeWidth="3"
                        >
                          <title>{`${p.label}: ${p.val} ${t('on_time')}`}</title>
                        </circle>
                        <circle
                          cx={lateCoords[idx].x}
                          cy={lateCoords[idx].y}
                          r="3.5"
                          fill={isDark ? '#0F172A' : '#FFFFFF'}
                          stroke={palette.amber}
                          strokeWidth="2.5"
                        >
                          <title>{`${p.label}: ${lateCoords[idx].val} ${t('status_late')}`}</title>
                        </circle>
                        <text
                          x={p.x}
                          y={176}
                          textAnchor="middle"
                          fill={idx === 5 ? palette.lime : palette.axisText}
                          fontSize="11"
                          fontWeight="800"
                        >
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </>
                );
              })()}
            </svg>
          </div>

          {/* Shift Note Footer Bar */}
          <div
            className={`mt-2 px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs ${
              isDark
                ? 'bg-slate-900/50 border-slate-700 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center space-x-2 truncate">
              <MessageSquareText className="w-4 h-4 text-sky-500 shrink-0" />
              {activeInspectEmp ? (
                <span className="truncate font-semibold">
                  <strong>
                    #{activeInspectEmp.badgeNumber} {activeInspectEmp.firstName}:
                  </strong>{' '}
                  {activeInspectEmp.latestNote ||
                    `${activeInspectEmp.totalHours}h / ${MANDATORY_WEEKLY_HOURS}h • ${
                      activeInspectEmp.punctualityRate
                    }% ${t('on_time')}`}
                </span>
              ) : (
                <span className="truncate opacity-80">{t('hover_bar_hint')}</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
