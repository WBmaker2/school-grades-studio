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
    const timer = window.setTimeout(onClose, toast.type === 'error' ? 5000 : 3400);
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
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] sm:w-auto sm:min-w-[300px] sm:max-w-md z-[120] px-4 py-3 rounded-2xl border shadow-xl flex items-start gap-2.5 animate-fadeIn pointer-events-none ${toneClass}`}
    >
      <Icon size={17} className="mt-0.5 flex-shrink-0" />
      <p className="text-xs sm:text-sm font-semibold leading-snug flex-1">{toast.message}</p>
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
