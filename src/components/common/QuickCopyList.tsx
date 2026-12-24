import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Keyboard, Layers, PictureInPicture2, Zap } from 'lucide-react';
import { useDocumentPip } from '../../hooks/useDocumentPip';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import { getNeisByteLength } from '../../utils/neis';
import {
  getDetectedNeisExtensionVersion,
  subscribeNeisExtensionEvents,
} from '../../utils/neisExtensionBridge';
import { NeisExtensionGuideModal } from '../modals/NeisExtensionGuideModal';
import { PipQuickCopyPortal } from './PipQuickCopyPortal';

export interface QuickCopyItem {
  key: string;
  copyKey: string;
  studentNo: number;
  areaLabel?: string;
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [keyboardActive, setKeyboardActive] = useState(false);
  const [extVersion, setExtVersion] = useState<string | null>(() => getDetectedNeisExtensionVersion());
  const [extGuideOpen, setExtGuideOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const setCopiedIds = useWorkspaceStore((s) => s.setCopiedIds);
  const pip = useDocumentPip();

  useEffect(() => {
    return subscribeNeisExtensionEvents({
      onConnected: (ver) => setExtVersion(ver),
    });
  }, []);

  const clampedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const copiedCount = items.filter((item) => copiedIds[item.copyKey]).length;
  const pct = items.length > 0 ? Math.round((copiedCount / items.length) * 100) : 0;

  useEffect(() => {
    if (!keyboardActive) return;
    rowRefs.current[clampedIndex]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [clampedIndex, keyboardActive]);

  const findNextUncopiedIndex = (fromIndex: number): number => {
    for (let i = fromIndex + 1; i < items.length; i++) {
      if (!copiedIds[items[i].copyKey]) return i;
    }
    return Math.min(items.length - 1, fromIndex + 1);
  };

  const handleCopyAndAdvance = (idx: number) => {
    const item = items[idx];
    if (!item) return;
    onCopySingle(item.text, item.copyKey);
    setActiveIndex(findNextUncopiedIndex(idx));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(items.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'c') {
      e.preventDefault();
      handleCopyAndAdvance(clampedIndex);
    }
  };

  const badgeTone =
    accentTone === 'rose'
      ? 'text-rose-700 bg-rose-100 dark:text-rose-200 dark:bg-rose-950/70'
      : 'text-emerald-700 bg-emerald-100 dark:text-emerald-200 dark:bg-emerald-950/70';

  return (
    <div
      ref={containerRef}
      role="listbox"
      tabIndex={0}
      onFocus={() => setKeyboardActive(true)}
      onBlur={() => setKeyboardActive(false)}
      onKeyDown={handleKeyDown}
      aria-label="나이스 키보드 연속 복사 목록"
      className="space-y-2.5 outline-none"
    >
      <div className="surface-card p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            복사 진행률 {copiedCount}/{items.length}명 ({pct}%)
          </span>
          <div className="w-20 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
              keyboardActive
                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Keyboard size={11} />
            <span>↑↓ 이동 · Enter 복사 후 다음</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setExtGuideOpen(true)}
            title={
              extVersion
                ? `NEIS 자동입력 확장프로그램(v${extVersion}) 연결됨 — 사용 안내 보기`
                : '크롬/엣지 확장프로그램을 설치해 NEIS 1번 칸 클릭 한 번으로 전체 자동입력'
            }
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
              extVersion
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800 hover:bg-amber-100'
            }`}
          >
            <Zap size={12} />
            <span>{extVersion ? '자동입력 연결됨' : '자동입력 설치'}</span>
          </button>
          <button
            type="button"
            onClick={() => (pip.isOpen ? pip.closePip() : void pip.openPip())}
            title={
              pip.isDocumentPipSupported
                ? '나이스 전체 화면 위에 항상 떠 있는 미니 복사 창 열기 (Document PiP)'
                : '별도 미니 팝업 창으로 열기'
            }
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
              pip.isOpen
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <PictureInPicture2 size={12} />
            <span>{pip.isOpen ? '미니 창 닫기' : '미니 창 띄우기'}</span>
          </button>
          <button
            type="button"
            onClick={onCopyAll}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <Layers size={12} />
            <span>전체 일괄 복사</span>
          </button>
        </div>
      </div>

      <PipQuickCopyPortal
        mountNode={pip.mountNode}
        pipWindow={pip.pipWindow}
        isFallbackPopup={pip.isFallbackPopup}
        items={items}
        byteLimit={byteLimit}
        copiedIds={copiedIds}
        accentTone={accentTone}
        onMarkCopied={(copyKey) => setCopiedIds((prev) => ({ ...prev, [copyKey]: true }))}
        onClose={pip.closePip}
      />

      <NeisExtensionGuideModal open={extGuideOpen} onClose={() => setExtGuideOpen(false)} />

      {items.map((item, idx) => {
        const isCopied = Boolean(copiedIds[item.copyKey]);
        const isSelected = keyboardActive && idx === clampedIndex;
        const bytes = getNeisByteLength(item.text);
        const isOver = bytes > byteLimit;

        return (
          <div
            key={item.key}
            ref={(el) => {
              rowRefs.current[idx] = el;
            }}
            onClick={() => {
              setActiveIndex(idx);
              containerRef.current?.focus();
            }}
            className={`p-2.5 rounded-xl border flex items-center gap-2.5 transition-all cursor-pointer ${
              isSelected
                ? 'ring-2 ring-indigo-500 border-indigo-400 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                : isCopied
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
              <p className="neis-prose line-clamp-2">
                {item.text}
              </p>
              <span
                className={`text-[10px] font-semibold tabular-nums ${
                  isOver ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-400'
                }`}
              >
                {item.text.length}자 · {bytes}/{byteLimit}B
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCopyAndAdvance(idx);
                containerRef.current?.focus();
              }}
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
