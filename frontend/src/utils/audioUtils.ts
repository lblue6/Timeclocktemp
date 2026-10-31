/**
 * Audio utility for handling mechanical punch stamp sound effects.
 *
 * Implements preloading, zero-latency playback, and safe error suppression
 * to adhere to mobile and web browser autoplay policies.
 */

let stampAudioInstance: HTMLAudioElement | null = null;

/**
 * Preloads the stamp.mp3 sound asset into browser memory.
 */
export const preloadStampSound = (): void => {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    if (!stampAudioInstance) {
      stampAudioInstance = new Audio('/assets/stamp.mp3');
      stampAudioInstance.preload = 'auto';
      stampAudioInstance.load();
    }
  } catch {
    // Ignore audio preloading errors in unsupported environments
  }
};

/**
 * Plays the mechanical stamp punch sound effect immediately.
 */
export const playPunchStampSound = (): void => {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
  try {
    if (!stampAudioInstance) {
      stampAudioInstance = new Audio('/assets/stamp.mp3');
      stampAudioInstance.preload = 'auto';
    }
    // Rewind to beginning in case successive punches occur quickly
    stampAudioInstance.currentTime = 0;
    const playPromise = stampAudioInstance.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Suppress browser autoplay / permission restriction rejections silently
      });
    }
  } catch {
    // Suppress playback errors safely so punch flow is never interrupted
  }
};
