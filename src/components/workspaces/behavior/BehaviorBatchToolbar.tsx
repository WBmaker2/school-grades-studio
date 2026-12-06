import { useEffect, useState } from 'react';
import { ClipboardPaste, Minus, Plus } from 'lucide-react';
import { estimateBatchCalls } from '../../../hooks/useSessionStats';

interface BehaviorBatchToolbarProps {
  rowCount: number;
  showPasteBox: boolean;
  pasteDraft: string;
  onTogglePasteBox: () => void;
  onChangePasteDraft: (val: string) => void;
  onApplyPaste: () => void;
  onResize: (targetSize: number) => void;
}

const PRESET_COUNTS = [10, 20, 25, 30] as const;

export function BehaviorBatchToolbar({
  rowCount,
  showPasteBox,
  pasteDraft,
  onTogglePasteBox,
  onChangePasteDraft,
  onApplyPaste,
  onResize,
}: BehaviorBatchToolbarProps) {
  const [countDraft, setCountDraft] = useState(String(rowCount));

  useEffect(() => {
    setCountDraft(String(rowCount));
  }, [rowCount]);

  const parsedDraft = parseInt(countDraft, 10);
  const isDirty = !Number.isNaN(parsedDraft) && parsedDraft !== rowCount;

  const commitDraft = () => {
    const parsed = parseInt(countDraft, 10);
    if (Number.isNaN(parsed)) {
      setCountDraft(String(rowCount));
      return;
    }
    const clamped = Math.max(1, Math.min(45, parsed));
    setCountDraft(String(clamped));
    if (clamped !== rowCount) {
      onResize(clamped);
    }
  };

  return (
    <>
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
            학급 전체 행동발달 표 ({rowCount}명 · 예상 호출 {estimateBatchCalls(rowCount)}회)
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            학생 수를 직접 입력(1~45명)하거나 엑셀·구글시트에서 복사해 붙여넣을 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 학생 수 직접 지정 (1~45명) */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--bg-card)] px-2 py-1">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 pl-0.5">
              학생 수
            </span>
            <button
              type="button"
              onClick={() => onResize(rowCount - 1)}
              disabled={rowCount <= 1}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              aria-label="학생 수 1명 줄이기"
              title="1명 줄이기"
            >
              <Minus size={12} />
            </button>
            <input
              type="number"
              min={1}
              max={45}
              value={countDraft}
              onChange={(e) => setCountDraft(e.target.value)}
              onBlur={commitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDraft();
                }
              }}
              aria-label="학생 수 직접 입력"
              className="surface-input w-12 text-center py-0.5 px-1 border rounded-lg text-xs font-extrabold tabular-nums"
            />
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">명</span>
            <button
              type="button"
              onClick={() => onResize(rowCount + 1)}
              disabled={rowCount >= 45}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
              aria-label="학생 수 1명 늘리기"
              title="1명 늘리기"
            >
              <Plus size={12} />
            </button>
            <button
              type="button"
              onClick={commitDraft}
              disabled={!isDirty}
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                isDirty
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-default'
              }`}
            >
              적용
            </button>
          </div>

          <div className="inline-flex items-center gap-1">
            {PRESET_COUNTS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => onResize(cnt)}
                aria-pressed={rowCount === cnt}
                className={`px-2 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer tabular-nums border transition-colors ${
                  rowCount === cnt
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                    : 'nav-utility-btn'
                }`}
              >
                {cnt}명
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onTogglePasteBox}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
              showPasteBox
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'nav-utility-btn'
            }`}
          >
            <ClipboardPaste size={13} />
            <span>엑셀·시트 붙여넣기</span>
          </button>
        </div>
      </div>

      {showPasteBox && (
        <div className="surface-card border rounded-xl p-3 space-y-2 animate-fadeIn">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            엑셀·구글시트 열을 그대로 복사해 붙여넣으세요 (성명 열이 있어도 자동 제외)
          </p>
          <textarea
            rows={4}
            value={pasteDraft}
            onChange={(e) => onChangePasteDraft(e.target.value)}
            placeholder={
              '예:\n번호\t인성\t학습\t교우\t관찰메모\n1\t매우우수\t우수\t매우우수\t모둠 활동 주도\n2\t우수\t보통\t우수\t친구를 잘 배려함'
            }
            className="surface-input w-full p-2.5 text-xs border rounded-xl font-mono"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onTogglePasteBox}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={onApplyPaste}
              disabled={!pasteDraft.trim()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-45 cursor-pointer"
            >
              표에 일괄 적용
            </button>
          </div>
        </div>
      )}
    </>
  );
}
