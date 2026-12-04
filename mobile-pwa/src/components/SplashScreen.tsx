import React from 'react';

interface SplashScreenProps {
  visible: boolean;
}

/**
 * Full-screen branded mobile Splash Screen displaying the Surestaff Time Clock Temp artwork.
 * Uses a white backdrop with object-contain so the framed layout scales cleanly across all viewports.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  return (
    <div
      className={`fixed inset-0 z-50 bg-white flex items-center justify-center pt-safe pb-safe transition-opacity duration-500 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
    >
      <img
        src="splash-screen.jpg"
        alt="Surestaff Time Clock Temp"
        className="w-full h-full object-contain select-none"
      />
    </div>
  );
};
