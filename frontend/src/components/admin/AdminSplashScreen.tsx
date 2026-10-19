import React, { useEffect, useState } from 'react';

interface AdminSplashScreenProps {
  /** Duration in milliseconds before the splash screen completes (default: 2000ms) */
  durationMs?: number;
  /** Callback fired once the splash screen timer and fade-out complete */
  onComplete: () => void;
}

/**
 * Full-screen splash overlay displayed for 2 seconds whenever the Admin Portal
 * is opened or switched to.
 *
 * Uses a layered composition:
 * 1. Background layer (`/assets/splash.jpg`) stretches corner-to-corner so the diagonal
 *    always crosses the exact center of the screen on any monitor aspect ratio.
 * 2. Foreground layer (`/assets/timeclock-icon.png` + "Time Clock" / "Temp" titles)
 *    maintains fixed dimensions so the icon and typography never distort or scale up.
 */
export const AdminSplashScreen: React.FC<AdminSplashScreenProps> = ({
  durationMs = 2000,
  onComplete,
}) => {
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);

  useEffect(() => {
    const fadeOutDuration = 300;
    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, Math.max(0, durationMs - fadeOutDuration));

    const completeTimer = setTimeout(() => {
      onComplete();
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(completeTimer);
    };
  }, [durationMs, onComplete]);

  return (
    <div
      role="status"
      aria-label="Loading Time Clock Temp Admin Portal"
      className={`fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#0B1D32] transition-opacity duration-300 ease-in-out ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Layer 1: Full-screen diagonal background that adapts corner-to-corner */}
      <img
        src="/assets/splash-bg.jpg"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="sync"
        className="absolute inset-0 w-full h-full object-fill select-none pointer-events-none"
      />

      {/* Layer 2: Fixed-size centered branding (never stretches regardless of screen size) */}
      <div className="relative z-10 flex flex-col items-center justify-center select-none pointer-events-none">
        <span className="text-[28px] font-extrabold text-slate-950 tracking-tight leading-none mb-3.5">
          Time Clock
        </span>

        <img
          src="/assets/timeclock-icon.png"
          alt="Time Clock Temp"
          loading="eager"
          decoding="sync"
          width={140}
          height={158}
          className="w-[140px] h-[158px] object-contain drop-shadow-md"
        />

        <span className="text-[28px] font-extrabold text-white tracking-tight leading-none mt-3.5">
          Temp
        </span>
      </div>
    </div>
  );
};
