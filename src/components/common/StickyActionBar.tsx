import { ArrowRight, Loader2, Sparkles } from 'lucide-react';

interface StickyActionBarProps {
  summaryText: string;
  estimatedCalls?: number;
  buttonLabel: string;
  disabled?: boolean;
  isLoading?: boolean;
  tone?: 'indigo' | 'emerald' | 'rose' | 'violet';
  onAction: () => void;
}

const BUTTON_TONE: Record<NonNullable<StickyActionBarProps['tone']>, string> = {
  indigo: 'bg-indigo-700 hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500',
  emerald: 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500',
  rose: 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500',
  violet: 'bg-violet-700 hover:bg-violet-800 dark:bg-violet-600 dark:hover:bg-violet-500',
};

export function StickyActionBar({
  summaryText,
  estimatedCalls,
  buttonLabel,
  disabled = false,
  isLoading = false,
  tone = 'indigo',
  onAction,
}: StickyActionBarProps) {
  return (
    <div className="sticky bottom-3 z-30 pt-2">
      <div className="surface-card border rounded-2xl px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <span className="font-bold text-slate-800 dark:text-slate-100">{summaryText}</span>
          {typeof estimatedCalls === 'number' && estimatedCalls > 0 && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
              예상 API 호출 약 {estimatedCalls}회
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onAction}
          disabled={disabled || isLoading}
          className={`${BUTTON_TONE[tone]} text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer`}
        >
          {isLoading ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={15} />}
          <span>{buttonLabel}</span>
          {!isLoading && <ArrowRight size={15} />}
        </button>
      </div>
    </div>
  );
}
