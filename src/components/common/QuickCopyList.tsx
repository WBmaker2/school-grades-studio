import { Check, Copy, Layers } from 'lucide-react';
import { getNeisByteLength } from '../../utils/neis';

export interface QuickCopyItem {
  key: string;
  copyKey: string;
  studentNo: number;
  text: string;
}

interface QuickCopyListProps {
  items: QuickCopyItem[];
  byteLimit: number;
  copiedIds: Record<string, boolean>;
  accentTone?: 'emerald' | 'rose';
  onCopySingle: (text: string, copyKey: string) => void;
  onCopyAll: () => void;
}

export function QuickCopyList({
  items,
  byteLimit,
  copiedIds,
  accentTone = 'emerald',
  onCopySingle,
  onCopyAll,
}: QuickCopyListProps) {
  const copiedCount = items.filter((item) => copiedIds[item.copyKey]).length;
  const pct = items.length > 0 ? Math.round((copiedCount / items.length) * 100) : 0;

  const badgeTone =
    accentTone === 'rose'
      ? 'text-rose-700 bg-rose-100 dark:text-rose-200 dark:bg-rose-950/70'
      : 'text-emerald-700 bg-emerald-100 dark:text-emerald-200 dark:bg-emerald-950/70';

  return (
    <div className="space-y-2.5">
      <div className="surface-card p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            복사 진행률 {copiedCount}/{items.length}명 ({pct}%)
          </span>
          <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={onCopyAll}
          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1 cursor-pointer"
        >
          <Layers size={12} />
          <span>전체 일괄 복사</span>
        </button>
      </div>

      {items.map((item) => {
        const isCopied = Boolean(copiedIds[item.copyKey]);
        const bytes = getNeisByteLength(item.text);
        const isOver = bytes > byteLimit;

        return (
          <div
            key={item.key}
            className={`p-2.5 rounded-xl border flex items-center gap-2.5 transition-colors ${
              isCopied
                ? 'bg-emerald-50/90 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700'
                : 'surface-card'
            }`}
          >
            <span
              className={`w-10 text-center text-xs font-extrabold py-1 rounded-lg flex-shrink-0 ${badgeTone}`}
            >
              {item.studentNo}번
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-800 dark:text-slate-100 line-clamp-2 leading-relaxed">
                {item.text}
              </p>
              <span
                className={`text-[10px] font-semibold ${
                  isOver ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-400'
                }`}
              >
                {item.text.length}자 · {bytes}/{byteLimit}B
              </span>
            </div>
            <button
              type="button"
              onClick={() => onCopySingle(item.text, item.copyKey)}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 flex-shrink-0 cursor-pointer transition-colors ${
                isCopied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 dark:bg-indigo-600 text-white hover:bg-indigo-600 dark:hover:bg-indigo-500'
              }`}
            >
              {isCopied ? <Check size={13} /> : <Copy size={13} />}
              <span>{isCopied ? '완료' : '복사'}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
