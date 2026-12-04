import React, { useEffect } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

/**
 * Theme-aware visual variants aligned with the SURESTAFF Light & Dark palette.
 * Uses neutral card surfaces (#FFFFFF light / #1D2124 dark) with semantic & brand accent stripes.
 */
const TOAST_STYLES: Record<
  ToastMessage["type"],
  {
    accentBorder: string;
    iconWrapper: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  success: {
    accentBorder: "border-l-emerald-600 dark:border-l-emerald-400",
    iconWrapper: "bg-emerald-500/10 dark:bg-emerald-400/15 text-emerald-600 dark:text-emerald-400",
    Icon: CheckCircle2,
  },
  error: {
    accentBorder: "border-l-[#B50141] dark:border-l-[#E90152]",
    iconWrapper: "bg-[#B50141]/10 dark:bg-[#E90152]/15 text-[#B50141] dark:text-[#E90152]",
    Icon: AlertCircle,
  },
  info: {
    accentBorder: "border-l-[#2E799E] dark:border-l-[#4BA3CC]",
    iconWrapper: "bg-[#2E799E]/10 dark:bg-[#2E799E]/20 text-[#2E799E] dark:text-[#4BA3CC]",
    Icon: Info,
  },
};

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-5 right-5 z-50 flex flex-col space-y-3 max-w-sm w-full pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

const ToastItem: React.FC<{
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}> = ({ toast, onDismiss }) => {
  useEffect(() => {
    // Auto-dismiss toast message after 2 seconds
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 2000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const { accentBorder, iconWrapper, Icon } = TOAST_STYLES[toast.type] || TOAST_STYLES.info;

  return (
    <div
      className={`pointer-events-auto flex items-center justify-between gap-3 p-3.5 rounded-xl shadow-xl border border-neutral-200 dark:border-[#2E343B] border-l-4 ${accentBorder} bg-white dark:bg-[#1D2124] text-neutral-900 dark:text-white text-sm font-semibold transition-all transform translate-y-0`}
    >
      <div className="flex items-center space-x-3 min-w-0">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${iconWrapper}`}>
          <Icon className="w-4 h-4" />
        </div>
        <span className="leading-snug break-words">{toast.message}</span>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="text-neutral-400 hover:text-[#B50141] dark:hover:text-[#E90152] hover:bg-neutral-100 dark:hover:bg-[#24292E] rounded-md p-1 flex-shrink-0 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
