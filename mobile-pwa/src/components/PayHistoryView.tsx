import React, { useEffect, useMemo, useState } from 'react';
import { MobileApi } from '../services/api';
import { MobilePayHistoryResponse } from '../types';
import { useAuth } from '../context/AuthContext';
import { buildYtdBreakdown } from '../utils/payStubCalculations';
import { PayYtdSummaryView } from './PayYtdSummaryView';
import { PayStubDetailView } from './PayStubDetailView';

export type PayHistorySection = 'stubs' | 'ytd';

interface PayHistoryViewProps {
  section: PayHistorySection;
  clientCompany: string;
  onSectionChange: (next: PayHistorySection) => void;
}

/**
 * Container coordinating the two distinct Pay History experiences:
 * - 'ytd': Next Payday, YTD totals, 2x2 actions, and Recent Pay Stubs list
 * - 'stubs': Pay Stub Details with Donut Chart, Show YTD, Expand All, Compare, and PDF export
 */
export const PayHistoryView: React.FC<PayHistoryViewProps> = ({
  section,
  clientCompany,
  onSectionChange,
}) => {
  const { employee } = useAuth();
  const [data, setData] = useState<MobilePayHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedStubIndex, setSelectedStubIndex] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await MobileApi.getPayHistory();
        setData(res);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const ytdBreakdown = useMemo(() => {
    if (!data) return null;
    return buildYtdBreakdown(data);
  }, [data]);

  if (loading || !data || !ytdBreakdown) {
    return (
      <div className="p-4 space-y-3 animate-pulse max-w-lg mx-auto">
        <div className="h-32 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
        <div className="grid grid-cols-2 gap-2.5">
          <div className="h-12 rounded-xl bg-gray-200 dark:bg-[#1D2124]" />
          <div className="h-12 rounded-xl bg-gray-200 dark:bg-[#1D2124]" />
        </div>
        <div className="h-44 rounded-2xl bg-gray-200 dark:bg-[#1D2124]" />
      </div>
    );
  }

  if (section === 'ytd') {
    return (
      <PayYtdSummaryView
        items={data.items}
        ytd={ytdBreakdown}
        onSelectStub={(idx) => {
          setSelectedStubIndex(idx);
          onSectionChange('stubs');
        }}
      />
    );
  }

  return (
    <PayStubDetailView
      items={data.items}
      selectedIndex={selectedStubIndex}
      ytd={ytdBreakdown}
      employee={employee}
      clientCompany={clientCompany}
      onSelectIndex={setSelectedStubIndex}
      onBackToSummary={() => onSectionChange('ytd')}
    />
  );
};
