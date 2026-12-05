import { useMemo } from 'react';
import { AlertTriangle, Loader2, RefreshCw, Scissors, Sparkles } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { CoachIssue, DuplicateInfo, NeisWarning } from '../../types/neis';
import { checkNeisWarnings, getNeisByteLength } from '../../utils/neis';
import { QualityCoachBadge } from './QualityCoachBadge';

interface NeisMetaBarProps {
  text: string;
  byteLimit?: number;
  dupInfo?: DuplicateInfo | null;
  isBusy?: boolean;
  onShorten?: () => void;
  onSanitize?: (warnings: NeisWarning[]) => void;
  onRewriteDup?: () => void;
  onCoachUpgrade?: (issues: CoachIssue[]) => void;
}

export function NeisMetaBar({
  text,
  byteLimit = 1500,
  dupInfo = null,
  isBusy = false,
  onShorten,
  onSanitize,
  onRewriteDup,
  onCoachUpgrade,
}: NeisMetaBarProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const str = String(text || '');
  const charCount = str.length;
  const byteCount = getNeisByteLength(str);
  const isOver = byteCount > byteLimit;
  const warnings = useMemo(() => checkNeisWarnings(str, customRules), [str, customRules]);
  const hasErrorWarn = warnings.some((w) => w.level === 'error');

  if (!str.trim()) return null;

  return (
    <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-start gap-1.5 text-[11px]">
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold tabular-nums ${
          isOver
            ? 'bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
        }`}
        title={`나이스 UTF-8 기준 ${byteCount} / ${byteLimit} 바이트`}
      >
        <span>{charCount}자</span>
        <span className="opacity-40">·</span>
        <span>
          {byteCount}/{byteLimit}B
        </span>
      </span>

      <QualityCoachBadge
        text={str}
        isBusy={isBusy}
        onUpgradeWithCoach={onCoachUpgrade}
      />

      {isOver && onShorten && (
        <button
          type="button"
          onClick={onShorten}
          disabled={isBusy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
          title="나이스 바이트 제한 이내로 자동 축약"
        >
          {isBusy ? <Loader2 size={11} className="animate-spin" /> : <Scissors size={11} />}
          <span>바이트 초과 · 자동 축약</span>
        </button>
      )}

      {warnings.length > 0 && (
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
            hasErrorWarn
              ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
              : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
          }`}
          title={warnings.map((w) => `[${w.category}] ${w.matched.join(', ')} — ${w.tip}`).join('\n')}
        >
          <AlertTriangle size={11} className="flex-shrink-0" />
          <span>
            {warnings[0].category}
            {warnings.length > 1 ? ` 외 ${warnings.length - 1}건` : `: ${warnings[0].matched[0]}`}
          </span>
        </span>
      )}

      {warnings.length > 0 && onSanitize && (
        <button
          type="button"
          onClick={() => onSanitize(warnings)}
          disabled={isBusy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
          title="기재 유의 표현을 나이스 안전 문체로 자동 순화"
        >
          {isBusy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
          <span>유의어 순화</span>
        </button>
      )}

      {dupInfo && (
        <>
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800 tabular-nums"
            title={`${dupInfo.peer}과(와) 문장 유사도 ${dupInfo.score}%${dupInfo.sameOpening ? ' (도입부 동일)' : ''}`}
          >
            <span>
              중복 주의 · {dupInfo.peer}({dupInfo.score}%)
            </span>
          </span>
          {onRewriteDup && (
            <button
              type="button"
              onClick={onRewriteDup}
              disabled={isBusy}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-indigo-700 text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
              title="다른 학생과 겹치지 않게 원클릭 재작성"
            >
              {isBusy ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
              <span>중복 해소</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
