import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Keyboard, Layers, X } from 'lucide-react';
import { getNeisByteLength } from '../../utils/neis';
import { copyToClipboard } from '../../utils/text';
import type { QuickCopyItem } from './QuickCopyList';

interface PipQuickCopyPortalProps {
  mountNode: HTMLElement | null;
  pipWindow: Window | null;
  isFallbackPopup: boolean;
  items: QuickCopyItem[];
  byteLimit: number;
  copiedIds: Record<string, boolean>;
  accentTone?: 'emerald' | 'rose' | 'teal';
  title?: string;
  onMarkCopied: (copyKey: string) => void;
  onClose: () => void;
}

export function PipQuickCopyPortal({
  mountNode,
  pipWindow,
  isFallbackPopup,
  items,
  byteLimit,
  copiedIds,
  accentTone = 'emerald',
  title = '나이스 미니 복사 창',
  onMarkCopied,
  onClose,
}: PipQuickCopyPortalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [statusMsg, setStatusMsg] = useState('↑↓ 이동 · Enter/Space로 복사 후 다음 이동');
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const clampedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const copiedCount = items.filter((item) => copiedIds[item.copyKey]).length;
  const pct = items.length > 0 ? Math.round((copiedCount / items.length) * 100) : 0;

  useEffect(() => {
    rowRefs.current[clampedIndex]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [clampedIndex]);

  const findNextUncopied = (fromIdx: number): number => {
    for (let i = fromIdx + 1; i < items.length; i++) {
      if (!copiedIds[items[i].copyKey]) return i;
    }
    return Math.min(items.length - 1, fromIdx + 1);
  };

  const handleCopyItem = async (idx: number) => {
    const item = items[idx];
    if (!item || !pipWindow) return;
    const ok = await copyToClipboard(item.text, pipWindow.document);
    if (ok) {
      onMarkCopied(item.copyKey);
      const label = item.areaLabel ? `${item.studentNo}번 ${item.areaLabel}` : `${item.studentNo}번`;
      setStatusMsg(`${label} 복사 완료! 나이스에 붙여넣기(Ctrl+V)하세요.`);
      setActiveIndex(findNextUncopied(idx));
    } else {
      setStatusMsg('복사에 실패했습니다. 창을 한 번 클릭한 뒤 다시 시도해주세요.');
    }
  };

  const handleCopyAll = async () => {
    if (!pipWindow || items.length === 0) return;
    const joined = items
      .map((it) => (it.areaLabel ? `${it.studentNo}번\t${it.areaLabel}\t${it.text}` : `${it.studentNo}번\t${it.text}`))
      .join('\n');
    const ok = await copyToClipboard(joined, pipWindow.document);
    setStatusMsg(ok ? `전체 ${items.length}건 일괄 복사 완료!` : '전체 복사에 실패했습니다.');
  };

  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (items.length === 0) return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        setActiveIndex((prev) => Math.min(items.length - 1, prev + 1));
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handleCopyItem(clampedIndex);
      }
    };
    pipWindow.addEventListener('keydown', onKeyDown);
    return () => pipWindow.removeEventListener('keydown', onKeyDown);
  });

  if (!mountNode || !pipWindow) return null;

  const badgeTone =
    accentTone === 'rose'
      ? 'text-rose-700 bg-rose-100 dark:text-rose-200 dark:bg-rose-950/70'
      : accentTone === 'teal'
        ? 'text-teal-700 bg-teal-100 dark:text-teal-200 dark:bg-teal-950/70'
        : 'text-emerald-700 bg-emerald-100 dark:text-emerald-200 dark:bg-emerald-950/70';

  const currentItem = items[clampedIndex];

  return createPortal(
    <div className="flex flex-col gap-2.5 text-slate-800 dark:text-slate-100 select-none">
      <div className="surface-card rounded-xl border p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold">
            <Keyboard size={14} className="text-indigo-500" />
            <span>{title}</span>
            {isFallbackPopup && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                팝업 모드
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyAll}
              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-indigo-600 text-white hover:bg-indigo-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Layers size={11} />
              <span>전체</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="미니 창 닫기"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-bold">
            {copiedCount}/{items.length}건 ({pct}%)
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 truncate">
          {statusMsg}
        </p>
      </div>

      {currentItem && (
        <div className="surface-subtle rounded-xl border p-2.5 space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
              선택됨: {currentItem.studentNo}번
              {currentItem.areaLabel ? ` · ${currentItem.areaLabel}` : ''}
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {currentItem.text.length}자 · {getNeisByteLength(currentItem.text)}/{byteLimit}B
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200 select-text max-h-24 overflow-y-auto">
            {currentItem.text}
          </p>
        </div>
      )}

      <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-0.5">
        {items.map((item, idx) => {
          const isCopied = Boolean(copiedIds[item.copyKey]);
          const isSelected = idx === clampedIndex;
          return (
            <button
              key={item.key}
              ref={(el) => {
                rowRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => void handleCopyItem(idx)}
              className={`w-full text-left p-2 rounded-xl border flex items-center gap-2 transition-all cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/40'
                  : isCopied
                    ? 'bg-emerald-50/90 border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-700'
                    : 'surface-card'
              }`}
            >
              <span
                className={`w-9 text-center text-[11px] font-extrabold py-0.5 rounded-lg flex-shrink-0 ${badgeTone}`}
              >
                {item.studentNo}번
              </span>
              {item.areaLabel && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex-shrink-0 max-w-[78px] truncate">
                  {item.areaLabel}
                </span>
              )}
              <span className="flex-1 min-w-0 text-[11px] truncate text-slate-700 dark:text-slate-200">
                {item.text}
              </span>
              <span
                className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 flex-shrink-0 ${
                  isCopied ? 'bg-emerald-600 text-white' : 'bg-slate-900 dark:bg-indigo-600 text-white'
                }`}
              >
                {isCopied ? <Check size={11} /> : <Copy size={11} />}
                <span>{isCopied ? '완료' : '복사'}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>,
    mountNode,
  );
}
