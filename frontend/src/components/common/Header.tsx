import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface HeaderProps {
  companyName?: string;
}

export const Header: React.FC<HeaderProps> = ({ companyName }) => {
  const { language, t } = useLanguage();
  const [currentDateTime, setCurrentDateTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const locale = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';

      // Format date e.g., "Wed, Aug 19"
      const datePart = now.toLocaleDateString(locale, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });

      // Format time e.g., "5:57 AM"
      const timePart = now.toLocaleTimeString(locale, {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });

      // Capitalize first letter of day/month for clean aesthetics
      const formattedDate = datePart.charAt(0).toUpperCase() + datePart.slice(1);
      setCurrentDateTime(`${formattedDate} ${timePart}`);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [language]);

  return (
    <div className="text-center mb-8">
      {/* Company Title */}
      <h1 className="text-2xl sm:text-3xl font-normal text-[#5A626A] tracking-tight mb-1">
        {companyName || t('company_name')}
      </h1>

      {/* Temporary Employee Subtitle */}
      <h2 className="text-base sm:text-lg font-medium text-slate-500 tracking-wide mb-2">
        {t('temporary_employee')}
      </h2>

      {/* Real-time Dynamic Clock */}
      <p className="text-lg sm:text-xl font-light text-[#7FB0D0] tracking-wide">
        {currentDateTime}
      </p>
    </div>
  );
};
