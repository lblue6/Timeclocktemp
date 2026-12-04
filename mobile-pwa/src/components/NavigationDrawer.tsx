import React, { useState } from 'react';
import { Home, User, Clock, Wallet, LogOut, ChevronDown, Menu } from 'lucide-react';
import { MobileView } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeView: MobileView;
  onNavigate: (view: MobileView, section?: string) => void;
  onLogout: () => void;
  companyName: string;
  badgeNumber: string;
}

/**
 * Slide-out navigation drawer styled with the SureStaff Black & Crimson palette
 * and full Light/Dark theme support.
 */
export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  isOpen,
  onClose,
  activeView,
  onNavigate,
  onLogout,
  companyName,
  badgeNumber,
}) => {
  const { t } = useLanguage();
  const [profileOpen, setProfileOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);

  const handleNav = (view: MobileView, section?: string) => {
    onNavigate(view, section);
    onClose();
  };

  const activeNavClass =
    'bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152] font-semibold';
  const idleNavClass = 'hover:bg-gray-50 dark:hover:bg-[#24292E]';

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-250 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isOpen}
      />

      {/* Drawer Panel */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[285px] max-w-[82vw] bg-white dark:bg-[#1D2124] shadow-2xl border-r border-gray-200 dark:border-[#2E343B] flex flex-col pt-safe pb-safe transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Main navigation"
      >
        {/* Top Drawer Header */}
        <div className="h-14 px-4 flex items-center gap-3.5 border-b border-gray-200 dark:border-[#2E343B] shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 -ml-1.5 rounded-lg text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-[#24292E]"
          >
            <Menu className="w-6 h-6" />
          </button>
          <span className="text-[15px] font-semibold text-gray-900 dark:text-white truncate">
            Surestaff - {companyName}
          </span>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto divide-y divide-gray-200/80 dark:divide-[#2E343B] text-[15px] text-gray-900 dark:text-neutral-100">
          {/* Dashboard */}
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className={`w-full px-5 py-4 flex items-center gap-4 text-left transition ${
              activeView === 'dashboard' ? activeNavClass : idleNavClass
            }`}
          >
            <Home className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
            <span>{t('dashboard')}</span>
          </button>

          {/* Profile (Expandable Accordion) */}
          <div>
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-expanded={profileOpen}
              className={`w-full px-5 py-4 flex items-center justify-between text-left transition ${
                activeView === 'profile' || activeView === 'security' ? activeNavClass : idleNavClass
              }`}
            >
              <span className="flex items-center gap-4">
                <User className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
                <span>{t('profile')}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#B50141] dark:text-[#E90152] transition-transform duration-200 ${
                  profileOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {profileOpen && (
              <div className="bg-gray-50/90 dark:bg-[#16191C] pl-14 pr-5 py-2 space-y-1 text-sm text-gray-600 dark:text-neutral-300 border-t border-gray-100 dark:border-[#2E343B]">
                <button
                  type="button"
                  onClick={() => handleNav('profile')}
                  className={`block w-full text-left py-2 transition ${
                    activeView === 'profile'
                      ? 'text-[#B50141] dark:text-[#E90152] font-semibold'
                      : 'hover:text-[#B50141] dark:hover:text-[#E90152]'
                  }`}
                >
                  {t('personalDetails')}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('security')}
                  className={`block w-full text-left py-2 transition ${
                    activeView === 'security'
                      ? 'text-[#B50141] dark:text-[#E90152] font-semibold'
                      : 'hover:text-[#B50141] dark:hover:text-[#E90152]'
                  }`}
                >
                  {t('changePin')}
                </button>
              </div>
            )}
          </div>

          {/* Timesheets */}
          <button
            type="button"
            onClick={() => handleNav('timesheets')}
            className={`w-full px-5 py-4 flex items-center gap-4 text-left transition ${
              activeView === 'timesheets' ? activeNavClass : idleNavClass
            }`}
          >
            <Clock className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
            <span>{t('timesheets')}</span>
          </button>

          {/* Pay History (Expandable Accordion) */}
          <div>
            <button
              type="button"
              onClick={() => setPayOpen((prev) => !prev)}
              aria-expanded={payOpen}
              className={`w-full px-5 py-4 flex items-center justify-between text-left transition ${
                activeView === 'pay-history' ? activeNavClass : idleNavClass
              }`}
            >
              <span className="flex items-center gap-4">
                <Wallet className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
                <span>{t('payHistory')}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#B50141] dark:text-[#E90152] transition-transform duration-200 ${
                  payOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {payOpen && (
              <div className="bg-gray-50/90 dark:bg-[#16191C] pl-14 pr-5 py-2 space-y-1 text-sm text-gray-600 dark:text-neutral-300 border-t border-gray-100 dark:border-[#2E343B]">
                <button
                  type="button"
                  onClick={() => handleNav('pay-history', 'stubs')}
                  className="block w-full text-left py-2 hover:text-[#B50141] dark:hover:text-[#E90152]"
                >
                  {t('payStubs')}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('pay-history', 'ytd')}
                  className="block w-full text-left py-2 hover:text-[#B50141] dark:hover:text-[#E90152]"
                >
                  {t('ytdSummary')}
                </button>
              </div>
            )}
          </div>

          {/* Log Out */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full px-5 py-4 flex items-center gap-4 text-left hover:bg-red-50/70 dark:hover:bg-red-950/30 transition"
          >
            <LogOut className="w-5 h-5 text-[#B50141] dark:text-[#E90152] shrink-0" />
            <span>{t('logOut')}</span>
          </button>
        </nav>

        {/* Drawer Footer */}
        <div className="px-5 py-3 border-t border-gray-200 dark:border-[#2E343B] text-xs text-gray-400 dark:text-neutral-500 flex items-center justify-between">
          <span>Badge #{badgeNumber}</span>
          <span>v2.0.0 PWA</span>
        </div>
      </aside>
    </>
  );
};
