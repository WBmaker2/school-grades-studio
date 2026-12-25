import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../../types/neis';

interface ToastBannerProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export function ToastBanner({ toast, onClose }: ToastBannerProps) {
  useEffect(() => {
    if (!toast) return;
    const duration = toast.action ? 7000 : toast.type === 'error' ? 5000 : 3400;
    const timer = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const toneClass =
    toast.type === 'error'
      ? 'bg-rose-600 text-white border-rose-500'
      : toast.type === 'info'
        ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-700'
        : 'bg-emerald-600 text-white border-emerald-500';

  const Icon =
    toast.type === 'error' ? AlertTriangle : toast.type === 'info' ? Info : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] sm:w-auto sm:min-w-[300px] sm:max-w-lg z-[120] px-4 py-3 rounded-2xl border shadow-xl flex items-center gap-2.5 animate-fadeIn pointer-events-none ${toneClass}`}
    >
      <Icon size={17} className="flex-shrink-0" />
      <p className="text-xs sm:text-sm font-semibold leading-snug flex-1">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onClose();
          }}
          className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer flex-shrink-0 pointer-events-auto transition-colors"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="알림 닫기"
        className="opacity-80 hover:opacity-100 p-0.5 cursor-pointer flex-shrink-0 pointer-events-auto"
      >
        <X size={15} />
      </button>
    </div>
  );
}
