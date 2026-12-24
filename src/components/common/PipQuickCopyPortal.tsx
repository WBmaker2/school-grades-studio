import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Keyboard, Layers, X, Zap } from 'lucide-react';
import { getNeisByteLength } from '../../utils/neis';
import {
  NEIS_EXTENSION_ZIP_FILENAME,
  armNeisExtensionAutofill,
  cancelNeisExtensionAutofill,
  getDetectedNeisExtensionVersion,
  getNeisExtensionZipUrl,
  subscribeNeisExtensionEvents,
} from '../../utils/neisExtensionBridge';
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
  const [extVersion, setExtVersion] = useState<string | null>(() => getDetectedNeisExtensionVersion());
  const [isArmed, setIsArmed] = useState(false);
  const [showExtGuide, setShowExtGuide] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState<'chrome' | 'edge' | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onMarkCopiedRef = useRef(onMarkCopied);
  onMarkCopiedRef.current = onMarkCopied;

  const clampedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const copiedCount = items.filter((item) => copiedIds[item.copyKey]).length;
  const pct = items.length > 0 ? Math.round((copiedCount / items.length) * 100) : 0;

  useEffect(() => {
    const unsubscribe = subscribeNeisExtensionEvents({
      onConnected: (version) => {
        setExtVersion(version);
        setShowExtGuide(false);
      },
      onProgress: (ev) => {
        if (ev.copyKey) {
          onMarkCopiedRef.current(ev.copyKey);
        }
        setStatusMsg(`⚡ NEIS 자동입력 중... ${ev.current}/${ev.total}명 완료`);
      },
      onDone: (ev) => {
        setIsArmed(false);
        if (ev.cancelled) {
          setStatusMsg(`자동입력 중단됨 (${ev.filled}/${ev.total}명 입력)`);
        } else if (ev.reason) {
          setStatusMsg(ev.reason);
        } else {
          setStatusMsg(`✅ ${ev.filled}/${ev.total}명 NEIS 자동입력 완료! NEIS [저장]을 눌러주세요.`);
        }
      },
    });
    return unsubscribe;
  }, []);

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

  const handleCopyExtPageUrl = async (browser: 'chrome' | 'edge') => {
    if (!pipWindow) return;
    const url = browser === 'chrome' ? 'chrome://extensions' : 'edge://extensions';
    const ok = await copyToClipboard(url, pipWindow.document);
    if (ok) {
      setCopiedAddr(browser);
      setStatusMsg(`${url} 복사됨! 새 탭 주소창에 붙여넣기하세요.`);
      window.setTimeout(() => setCopiedAddr((prev) => (prev === browser ? null : prev)), 2000);
    }
  };

  const zipDownloadUrl = getNeisExtensionZipUrl();

  const handleToggleAutofill = async () => {
    if (items.length === 0) return;
    if (isArmed) {
      cancelNeisExtensionAutofill();
      setIsArmed(false);
      setStatusMsg('NEIS 자동입력 대기를 취소했습니다.');
      return;
    }

    const payload = items.map((it) => ({
      studentNo: it.studentNo,
      copyKey: it.copyKey,
      areaLabel: it.areaLabel,
      text: it.text,
    }));

    const ack = await armNeisExtensionAutofill(payload, title);
    if (ack.ok) {
      setIsArmed(true);
      setShowExtGuide(false);
      if (ack.neisTabsCount > 0) {
        setStatusMsg(`⚡ ${ack.count}명 대기 중! NEIS 1번 입력칸을 한 번 클릭하세요.`);
      } else {
        setStatusMsg(`⚡ ${ack.count}명 준비 완료! NEIS(또는 모의 테스트) 탭에서 1번 칸을 클릭하세요.`);
      }
    } else {
      setIsArmed(false);
      setShowExtGuide(true);
      setStatusMsg('확장프로그램 미연결: 아래 안내대로 확장프로그램을 로드해 주세요.');
    }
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
              onClick={() => void handleToggleAutofill()}
              title={
                extVersion
                  ? `NEIS 자동입력 확장 v${extVersion} 연결됨 — 누른 뒤 NEIS 1번 칸 클릭`
                  : '크롬/엣지 확장프로그램으로 NEIS 1번 칸 클릭 한 번에 전체 순차 입력'
              }
              className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                isArmed
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : extVersion
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white'
              }`}
            >
              <Zap size={11} />
              <span>{isArmed ? '대기취소' : '자동입력'}</span>
            </button>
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
        {showExtGuide && (
          <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-2.5 text-[10.5px] text-amber-950 dark:text-amber-100 space-y-2">
            <div className="flex items-center justify-between font-extrabold">
              <span>⚡ NEIS 자동입력 확장 설치 (1분)</span>
              <button
                type="button"
                onClick={() => setShowExtGuide(false)}
                className="text-amber-700 dark:text-amber-300 underline cursor-pointer"
              >
                닫기
              </button>
            </div>
            <div className="space-y-1.5">
              <a
                href={zipDownloadUrl}
                download={NEIS_EXTENSION_ZIP_FILENAME}
                className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1"
              >
                <Download size={12} />
                <span>확장프로그램 ZIP 다운로드</span>
              </a>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyExtPageUrl('chrome')}
                  className="py-1 px-1.5 rounded-md bg-white/90 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {copiedAddr === 'chrome' ? '✓ 복사됨!' : 'Chrome 주소 복사'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyExtPageUrl('edge')}
                  className="py-1 px-1.5 rounded-md bg-white/90 dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {copiedAddr === 'edge' ? '✓ 복사됨!' : 'Edge 주소 복사'}
                </button>
              </div>
            </div>
            <ol className="list-decimal list-inside space-y-0.5 leading-snug text-[10px]">
              <li>위 버튼으로 ZIP 다운로드 후 <b>압축 풀기</b></li>
              <li>크롬/엣지 주소창에 복사한 주소 붙여넣기</li>
              <li><b>개발자 모드</b> 켜기 → <b>압축해제된 확장 프로그램 로드</b></li>
              <li>
                <code>manifest.json</code>이 보이는 <b>neis-autofill</b> 폴더 선택
              </li>
              <li>스튜디오·NEIS 탭 <b>새로고침(F5)</b> 후 다시 클릭</li>
            </ol>
          </div>
        )}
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
