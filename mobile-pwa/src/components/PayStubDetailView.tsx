import React, { useState } from 'react';
import { ArrowLeft, ChevronDown, FileDown } from 'lucide-react';
import { EmployeePublic, MobilePayHistoryItem } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  ComputedPayBreakdown,
  buildPayStubBreakdown,
  formatCurrency,
} from '../utils/payStubCalculations';
import { generatePayStubPdf } from '../utils/generatePayStubPdf';

interface PayStubDetailViewProps {
  items: MobilePayHistoryItem[];
  selectedIndex: number;
  ytd: ComputedPayBreakdown;
  employee: EmployeePublic | null;
  clientCompany: string;
  onSelectIndex: (index: number) => void;
  onBackToSummary: () => void;
}

/**
 * Interactive Pay Stub Details screen featuring a 3-segment SVG Donut Chart,
 * Compare Pay Stub, Show YTD toggle, Expand All accordions, and 1-click official PDF export.
 */
export const PayStubDetailView: React.FC<PayStubDetailViewProps> = ({
  items,
  selectedIndex,
  ytd,
  employee,
  clientCompany,
  onSelectIndex,
  onBackToSummary,
}) => {
  const { t } = useLanguage();
  const { isDark } = useTheme();

  const [showYtd, setShowYtd] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [expanded, setExpanded] = useState({
    deductions: false,
    taxes: false,
    gross: false,
  });

  if (items.length === 0) {
    return (
      <div className="p-6 text-center max-w-lg mx-auto">
        <p className="text-xs text-gray-500 dark:text-neutral-400">No pay stubs available yet.</p>
      </div>
    );
  }

  const safeIndex = Math.min(selectedIndex, items.length - 1);
  const currentStub = buildPayStubBreakdown(items[safeIndex]);
  const previousItem = items[safeIndex + 1];
  const previousStub = previousItem ? buildPayStubBreakdown(previousItem) : null;

  const activeData = showYtd ? ytd : currentStub;
  const allExpanded = expanded.deductions && expanded.taxes && expanded.gross;

  const toggleExpandAll = () => {
    const next = !allExpanded;
    setExpanded({ deductions: next, taxes: next, gross: next });
  };

  const handleDownloadPdf = () => {
    if (!employee) return;
    generatePayStubPdf({
      employee,
      clientCompany,
      current: currentStub,
      ytd,
    });
  };

  // SVG Donut geometry
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const donutTotal = Math.max(0.01, activeData.netPay + activeData.deductions + activeData.taxes.total);
  const netLen = (activeData.netPay / donutTotal) * circumference;
  const dedLen = (activeData.deductions / donutTotal) * circumference;
  const taxLen = (activeData.taxes.total / donutTotal) * circumference;

  const netColor = isDark ? '#E5E7EB' : '#111827';
  const taxColor = isDark ? '#E90152' : '#B50141';
  const dedColor = '#F59E0B';
  const trackColor = isDark ? '#2E343B' : '#E5E7EB';

  const netDiff = previousStub ? currentStub.netPay - previousStub.netPay : 0;

  return (
    <div className="p-4 space-y-4 max-w-lg mx-auto pb-8">
      {/* Sub-header Bar with Back, Title, and PDF Export Button */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToSummary}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-neutral-300 hover:text-[#B50141] dark:hover:text-[#E90152] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('ytdSummary')}</span>
        </button>

        <h2 className="text-sm font-bold text-gray-900 dark:text-white">{t('payStubDetails')}</h2>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={!employee}
          aria-label="Download Pay Stub PDF"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border-[1.5px] border-[#B50141] dark:border-[#E90152] bg-[#B50141]/5 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] text-[11px] font-extrabold tracking-wide hover:opacity-85 active:scale-95 disabled:opacity-50 transition"
        >
          <FileDown className="w-3.5 h-3.5" />
          <span>PDF</span>
        </button>
      </div>

      {/* Period Selector */}
      {items.length > 1 && !showYtd && (
        <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#1D2124] border border-gray-200 dark:border-[#2E343B] rounded-xl px-3 py-2">
          <span className="text-xs font-semibold text-gray-500 dark:text-neutral-400">Pay Date:</span>
          <select
            value={safeIndex}
            onChange={(e) => onSelectIndex(Number(e.target.value))}
            aria-label="Select pay period"
            className="text-xs font-bold bg-transparent text-gray-900 dark:text-white focus:outline-none cursor-pointer"
          >
            {items.map((it, idx) => {
              const b = buildPayStubBreakdown(it);
              return (
                <option key={it.id} value={idx} className="bg-white dark:bg-[#1D2124]">
                  {b.payDateFormatted} ({b.periodFormatted})
                </option>
              );
            })}
          </select>
        </div>
      )}

      {/* Donut Chart + Action Controls Card */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-4 border border-gray-200 dark:border-[#2E343B] shadow-sm space-y-4 transition-colors">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-gray-600 dark:text-neutral-400">
            {activeData.payDateFormatted}
          </span>
          <span className="font-mono font-semibold text-[#B50141] dark:text-[#E90152]">
            {activeData.periodFormatted}
          </span>
        </div>

        {/* SVG Donut Chart */}
        <div className="flex flex-col items-center py-1">
          <div className="relative w-48 h-48 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="w-44 h-44 -rotate-90" role="img" aria-label="Pay breakdown chart">
              <circle cx="70" cy="70" r={radius} fill="none" stroke={trackColor} strokeWidth="24" />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={netColor}
                strokeWidth="24"
                strokeDasharray={`${netLen} ${circumference}`}
                strokeDashoffset={0}
              />
              {dedLen > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={dedColor}
                  strokeWidth="24"
                  strokeDasharray={`${dedLen} ${circumference}`}
                  strokeDashoffset={-netLen}
                />
              )}
              {taxLen > 0 && (
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={taxColor}
                  strokeWidth="24"
                  strokeDasharray={`${taxLen} ${circumference}`}
                  strokeDashoffset={-(netLen + dedLen)}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-[10px] font-semibold uppercase text-gray-500 dark:text-neutral-400">
                {showYtd ? t('ytdNet') : t('netWages')}
              </span>
              <span className="text-sm font-extrabold font-mono text-gray-900 dark:text-white">
                {formatCurrency(activeData.netPay)}
              </span>
            </div>
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap justify-center gap-3 text-[11px] mt-1">
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-neutral-400">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: netColor }} />
              Net: <strong className="text-gray-900 dark:text-white">{formatCurrency(activeData.netPay)}</strong>
            </span>
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-neutral-400">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: taxColor }} />
              {t('taxes')}:{' '}
              <strong className="text-gray-900 dark:text-white">{formatCurrency(activeData.taxes.total)}</strong>
            </span>
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-neutral-400">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: dedColor }} />
              {t('deductions')}:{' '}
              <strong className="text-gray-900 dark:text-white">{formatCurrency(activeData.deductions)}</strong>
            </span>
          </div>
        </div>

        {/* Compare Pay Stub Button */}
        <button
          type="button"
          onClick={() => setCompareOpen((prev) => !prev)}
          disabled={!previousStub}
          className="w-full py-2.5 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-bold shadow-sm hover:bg-neutral-900 dark:hover:bg-[#d10149] disabled:opacity-50 active:scale-[0.99] transition"
        >
          {compareOpen ? t('hideComparison') : t('comparePayStub')}
        </button>

        {/* Show YTD + Expand All Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setShowYtd((prev) => !prev)}
            className={`py-2 rounded-xl text-xs font-bold border-[1.5px] transition ${
              showYtd
                ? 'border-[#B50141] dark:border-[#E90152] bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152]'
                : 'border-black dark:border-[#2E343B] text-gray-900 dark:text-white hover:border-[#B50141] dark:hover:border-[#E90152]'
            }`}
          >
            {showYtd ? t('showCurrent') : t('showYtd')}
          </button>

          <button
            type="button"
            onClick={toggleExpandAll}
            className="py-2 rounded-xl text-xs font-bold border-[1.5px] border-black dark:border-[#2E343B] text-gray-900 dark:text-white hover:border-[#B50141] dark:hover:border-[#E90152] transition"
          >
            {allExpanded ? t('collapseAll') : t('expandAll')}
          </button>
        </div>

        {/* Comparison Panel */}
        {compareOpen && previousStub && (
          <div className="bg-gray-50 dark:bg-[#24292E] border border-gray-200 dark:border-[#2E343B] rounded-xl p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between font-bold">
              <span className="text-gray-800 dark:text-white">vs. {previousStub.payDateShort}</span>
              <span
                className={`font-mono ${
                  netDiff >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#B50141] dark:text-[#E90152]'
                }`}
              >
                {netDiff >= 0 ? '+' : ''}
                {formatCurrency(netDiff)} Net
              </span>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-gray-500 dark:text-neutral-400">
              <span>
                Gross: {formatCurrency(currentStub.grossPay)} vs {formatCurrency(previousStub.grossPay)}
              </span>
              <span>
                OT: {currentStub.overtimeHours.toFixed(1)}h vs {previousStub.overtimeHours.toFixed(1)}h
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Expandable Breakdown Accordions */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl border border-gray-200 dark:border-[#2E343B] shadow-sm overflow-hidden divide-y divide-gray-200 dark:divide-[#2E343B] transition-colors">
        {/* Take Home Pay — Net Wages */}
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: netColor }} />
            <div>
              <span className="text-[11px] text-gray-500 dark:text-neutral-400 block">{t('takeHomePay')}</span>
              <span className="text-sm font-bold text-gray-900 dark:text-white">{t('netWages')}</span>
            </div>
          </div>
          <span className="text-base font-extrabold font-mono text-gray-900 dark:text-white">
            {formatCurrency(activeData.netPay)}
          </span>
        </div>

        {/* Deductions Accordion */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => ({ ...prev, deductions: !prev.deductions }))}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-[#24292E] transition"
          >
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: dedColor }} />
              <span className="text-sm font-bold text-gray-900 dark:text-white">{t('deductions')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold font-mono text-gray-900 dark:text-white">
                {formatCurrency(activeData.deductions)}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform ${
                  expanded.deductions ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>
          {expanded.deductions && (
            <div className="bg-gray-50 dark:bg-[#16191C] px-4 py-3 text-xs text-gray-600 dark:text-neutral-300 flex justify-between font-mono border-t border-gray-100 dark:border-[#2E343B]">
              <span>Benefits & Standard Withholding</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {formatCurrency(activeData.deductions)}
              </span>
            </div>
          )}
        </div>

        {/* Taxes Accordion */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => ({ ...prev, taxes: !prev.taxes }))}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-[#24292E] transition"
          >
            <div className="flex items-center gap-3">
              <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: taxColor }} />
              <span className="text-sm font-bold text-gray-900 dark:text-white">{t('taxes')}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold font-mono text-[#B50141] dark:text-[#E90152]">
                {formatCurrency(activeData.taxes.total)}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform ${
                  expanded.taxes ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>
          {expanded.taxes && (
            <div className="bg-gray-50 dark:bg-[#16191C] px-4 py-3 text-xs text-gray-600 dark:text-neutral-300 space-y-1.5 font-mono border-t border-gray-100 dark:border-[#2E343B]">
              <div className="flex justify-between">
                <span>FITWH (Federal Income)</span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.taxes.fitwh)}</span>
              </div>
              <div className="flex justify-between">
                <span>MED (Medicare 1.45%)</span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.taxes.med)}</span>
              </div>
              <div className="flex justify-between">
                <span>SOC (Social Security 6.2%)</span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.taxes.soc)}</span>
              </div>
              <div className="flex justify-between">
                <span>IL (Illinois State 4.95%)</span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.taxes.il)}</span>
              </div>
            </div>
          )}
        </div>

        {/* Gross Earnings Accordion */}
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => ({ ...prev, gross: !prev.gross }))}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-[#24292E] transition"
          >
            <span className="text-sm font-bold text-gray-900 dark:text-white">{t('grossEarnings')}</span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold font-mono text-gray-900 dark:text-white">
                {formatCurrency(activeData.grossPay)}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-gray-400 transition-transform ${
                  expanded.gross ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>
          {expanded.gross && (
            <div className="bg-gray-50 dark:bg-[#16191C] px-4 py-3 text-xs text-gray-600 dark:text-neutral-300 space-y-1.5 font-mono border-t border-gray-100 dark:border-[#2E343B]">
              <div className="flex justify-between">
                <span>
                  Hourly ({activeData.regularHours.toFixed(2)}h @ {formatCurrency(activeData.hourlyRate)})
                </span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.regularPay)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  Overtime ({activeData.overtimeHours.toFixed(2)}h @ {formatCurrency(activeData.overtimeRate)})
                </span>
                <span className="text-gray-900 dark:text-white">{formatCurrency(activeData.overtimePay)}</span>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
