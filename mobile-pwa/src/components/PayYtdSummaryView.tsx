import React, { useState } from 'react';
import { ChevronRight, HelpCircle, X } from 'lucide-react';
import { MobilePayHistoryItem } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  ComputedPayBreakdown,
  buildPayStubBreakdown,
  formatCurrency,
  getNextPaydayLabel,
} from '../utils/payStubCalculations';

interface PayYtdSummaryViewProps {
  items: MobilePayHistoryItem[];
  ytd: ComputedPayBreakdown;
  onSelectStub: (index: number) => void;
}

/**
 * YTD Summary & Pay Hub modeled after modern payroll portals (Next Payday, 2x2 Action Grid,
 * and clickable Recent Pay Stubs) styled in the SureStaff Black & Crimson UI.
 */
export const PayYtdSummaryView: React.FC<PayYtdSummaryViewProps> = ({
  items,
  ytd,
  onSelectStub,
}) => {
  const { t } = useLanguage();
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const nextPayday = getNextPaydayLabel();

  return (
    <div className="p-4 space-y-5 max-w-lg mx-auto pb-8">
      {/* Next Payday + YTD Totals Hero Card */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl p-5 border border-gray-200 dark:border-[#2E343B] shadow-sm text-center space-y-1 transition-colors">
        <p className="text-xs font-medium text-gray-500 dark:text-neutral-400">{t('nextPaydayOn')}</p>
        <h2 className="text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white">
          {nextPayday}
        </h2>

        <div className="pt-3.5 mt-3.5 grid grid-cols-3 gap-2 border-t border-gray-200 dark:border-[#2E343B]">
          <div>
            <span className="text-[10px] uppercase font-semibold text-gray-500 dark:text-neutral-400 block">
              {t('ytdGross')}
            </span>
            <span className="text-xs font-bold font-mono text-gray-900 dark:text-white">
              {formatCurrency(ytd.grossPay)}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-semibold text-gray-500 dark:text-neutral-400 block">
              {t('ytdTaxes')}
            </span>
            <span className="text-xs font-bold font-mono text-[#B50141] dark:text-[#E90152]">
              {formatCurrency(ytd.taxes.total)}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-semibold text-gray-500 dark:text-neutral-400 block">
              {t('ytdNet')}
            </span>
            <span className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {formatCurrency(ytd.netPay)}
            </span>
          </div>
        </div>
      </section>

      {/* 2x2 Quick Action Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onSelectStub(0)}
          disabled={items.length === 0}
          className="py-3 px-3 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-bold shadow-sm hover:bg-neutral-900 dark:hover:bg-[#d10149] active:scale-[0.99] disabled:opacity-50 transition"
        >
          {t('allPayStubs')}
        </button>

        <button
          type="button"
          onClick={() =>
            setInfoNotice(
              'Direct Deposit: Active · Net pay deposited electronically to account ending in ••••7966.'
            )
          }
          className="py-3 px-3 rounded-xl bg-white dark:bg-[#1D2124] text-gray-900 dark:text-white border-[1.5px] border-black dark:border-[#2E343B] hover:border-[#B50141] dark:hover:border-[#E90152] text-xs font-bold active:scale-[0.99] transition"
        >
          {t('directDeposit')}
        </button>

        <button
          type="button"
          onClick={() =>
            setInfoNotice(
              `YTD Taxes Withheld: FITWH ${formatCurrency(ytd.taxes.fitwh)} · MED ${formatCurrency(
                ytd.taxes.med
              )} · SOC ${formatCurrency(ytd.taxes.soc)} · IL ${formatCurrency(ytd.taxes.il)}`
            )
          }
          className="py-3 px-3 rounded-xl bg-white dark:bg-[#1D2124] text-gray-900 dark:text-white border-[1.5px] border-black dark:border-[#2E343B] hover:border-[#B50141] dark:hover:border-[#E90152] text-xs font-bold active:scale-[0.99] transition"
        >
          {t('taxes')}
        </button>

        <button
          type="button"
          onClick={() =>
            setInfoNotice(
              'Paperless Options: Enabled — Electronic Pay Stubs & annual W-2 statements are active.'
            )
          }
          className="py-3 px-3 rounded-xl bg-white dark:bg-[#1D2124] text-gray-900 dark:text-white border-[1.5px] border-black dark:border-[#2E343B] hover:border-[#B50141] dark:hover:border-[#E90152] text-xs font-bold active:scale-[0.99] transition"
        >
          {t('paperlessOptions')}
        </button>
      </div>

      {/* Inline Info Banner when tapping Direct Deposit / Taxes / Paperless */}
      {infoNotice && (
        <div className="bg-[#B50141]/5 dark:bg-[#E90152]/15 border border-[#B50141]/40 dark:border-[#E90152]/40 rounded-xl p-3 text-xs text-gray-900 dark:text-white flex items-start justify-between gap-2">
          <span>{infoNotice}</span>
          <button
            type="button"
            onClick={() => setInfoNotice(null)}
            aria-label="Close notice"
            className="text-[#B50141] dark:text-[#E90152] p-0.5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Payroll Help Line */}
      <button
        type="button"
        onClick={() =>
          setInfoNotice(
            'Need help with your pay stub or tax withholdings? Contact SureStaff Payroll at (847) 759-7200.'
          )
        }
        className="w-full flex items-center justify-center gap-2 text-xs font-semibold text-[#B50141] dark:text-[#E90152] py-1 hover:underline"
      >
        <HelpCircle className="w-4 h-4" />
        <span>{t('questionsPayTaxes')}</span>
      </button>

      {/* Recent Pay Stubs List */}
      <section className="bg-white dark:bg-[#1D2124] rounded-2xl border border-gray-200 dark:border-[#2E343B] shadow-sm overflow-hidden transition-colors">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-[#2E343B] flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-neutral-400">
            {t('recentPayStubs')}
          </h3>
          <span className="text-[11px] font-semibold text-[#B50141] dark:text-[#E90152]">
            {items.length} {items.length === 1 ? 'stub' : 'stubs'}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="p-6 text-center text-xs text-gray-400 dark:text-neutral-500">
            No pay stubs available yet.
          </p>
        ) : (
          <div className="divide-y divide-gray-200 dark:divide-[#2E343B]">
            {items.map((item, idx) => {
              const breakdown = buildPayStubBreakdown(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectStub(idx)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-[#24292E] active:bg-gray-100 dark:active:bg-[#2E343B] transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-gray-900 dark:text-white truncate">
                      {breakdown.payDateFormatted}
                    </div>
                    <div className="text-[11px] text-gray-500 dark:text-neutral-400 font-mono mt-0.5">
                      Net {formatCurrency(breakdown.netPay)} · {breakdown.totalHours.toFixed(1)} hrs
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
