import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Displays a native "Add to Home Screen" banner on Android Chrome (via beforeinstallprompt)
 * and a concise Safari Share-sheet guide on iOS. Automatically hides when already installed.
 */
export const InstallPromptBanner: React.FC = () => {
  const { t } = useLanguage();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIos(iosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  if (isStandalone || dismissed || (!deferredPrompt && !isIos)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="bg-[#B50141]/10 dark:bg-[#E90152]/15 border border-[#B50141]/25 dark:border-[#E90152]/30 rounded-2xl p-3.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-black dark:bg-[#E90152] text-white flex items-center justify-center shrink-0">
          {isIos ? <Share className="w-4 h-4" /> : <Download className="w-4 h-4" />}
        </div>
        <div className="text-xs text-gray-900 dark:text-white min-w-0">
          <p className="font-semibold truncate">{t('installTitle')}</p>
          <p className="text-[11px] text-gray-600 dark:text-neutral-300 truncate">
            {isIos ? t('installDescIos') : t('installDescAndroid')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="px-3 py-1.5 rounded-xl bg-black dark:bg-[#E90152] text-white text-xs font-semibold active:scale-95 transition"
          >
            {t('installBtn')}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install banner"
          className="p-1.5 rounded-lg text-gray-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
