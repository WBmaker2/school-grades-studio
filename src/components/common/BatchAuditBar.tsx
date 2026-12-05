import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Filter, Loader2, ShieldAlert, Sparkles } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import type { DuplicateInfo } from '../../types/neis';
import { checkNeisWarnings, getNeisByteLength } from '../../utils/neis';

export interface AuditableItem {
  id: string | number;
  text: string;
  isBlank?: boolean;
}

interface BatchAuditBarProps {
  items: AuditableItem[];
  byteLimit: number;
  duplicates: Record<string | number, DuplicateInfo>;
  onlyIssues: boolean;
  isFixingBatch: boolean;
  onToggleOnlyIssues: (next: boolean) => void;
  onBatchFix?: () => void;
}

export function BatchAuditBar({
  items,
  byteLimit,
  duplicates,
  onlyIssues,
  isFixingBatch,
  onToggleOnlyIssues,
  onBatchFix,
}: BatchAuditBarProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const coachEnabled = useSettingsStore((s) => s.coachEnabled);
  const toggleCoachEnabled = useSettingsStore((s) => s.toggleCoachEnabled);
  const setShowCustomRulesModal = useUiStore((s) => s.setShowCustomRulesModal);

  const stats = useMemo(() => {
    let overBytes = 0;
    let warnItems = 0;
    let dupItems = 0;
    let totalIssues = 0;

    items.forEach((it, idx) => {
      if (it.isBlank || !it.text.trim()) return;
      const isOver = getNeisByteLength(it.text) > byteLimit;
      const hasWarn = checkNeisWarnings(it.text, customRules).length > 0;
      const hasDup = Boolean(duplicates[it.id ?? idx]);
      if (isOver) overBytes++;
      if (hasWarn) warnItems++;
      if (hasDup) dupItems++;
      if (isOver || hasWarn || hasDup) totalIssues++;
    });

    return { overBytes, warnItems, dupItems, totalIssues };
  }, [items, byteLimit, duplicates, customRules]);

  if (items.length === 0) return null;

  return (
    <div className="surface-subtle rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        {stats.totalIssues === 0 ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 size={14} />
            <span>전체 {items.length}건 나이스 검수 통과</span>
          </span>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 font-extrabold text-amber-700 dark:text-amber-300">
              <AlertTriangle size={14} />
              <span>검수 필요 {stats.totalIssues}건</span>
            </span>
            {stats.overBytes > 0 && (
              <span className="px-2 py-0.5 rounded-md font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200">
                바이트 초과 {stats.overBytes}
              </span>
            )}
            {stats.warnItems > 0 && (
              <span className="px-2 py-0.5 rounded-md font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                유의 표현 {stats.warnItems}
              </span>
            )}
            {stats.dupItems > 0 && (
              <span className="px-2 py-0.5 rounded-md font-bold bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-200">
                중복 주의 {stats.dupItems}
              </span>
            )}
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          onClick={toggleCoachEnabled}
          aria-pressed={coachEnabled}
          className={`px-2.5 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
            coachEnabled
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800'
              : 'nav-utility-btn'
          }`}
          title="로컬 AI 생기부 품질 코칭 점수 표시 켜기/끄기"
        >
          <Sparkles size={12} />
          <span>품질 코칭 {coachEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowCustomRulesModal(true)}
          className="nav-utility-btn px-2.5 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1 cursor-pointer"
          title="학교·교사 커스텀 금지어 사전 설정"
        >
          <ShieldAlert size={12} className="text-amber-500" />
          <span>금지어 사전{customRules.length > 0 ? ` (${customRules.length})` : ''}</span>
        </button>

        {stats.totalIssues > 0 && (
          <button
            type="button"
            onClick={() => onToggleOnlyIssues(!onlyIssues)}
            className={`px-2.5 py-1.5 rounded-xl font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
              onlyIssues
                ? 'bg-amber-500 text-white border-amber-500'
                : 'nav-utility-btn'
            }`}
          >
            <Filter size={12} />
            <span>{onlyIssues ? '전체 보기' : '검수 항목만 보기'}</span>
          </button>
        )}

        {stats.totalIssues > 0 && onBatchFix && (
          <button
            type="button"
            onClick={onBatchFix}
            disabled={isFixingBatch}
            className="px-3 py-1.5 rounded-xl font-bold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isFixingBatch ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            <span>문제 문장 일괄 보정</span>
          </button>
        )}
      </div>
    </div>
  );
}
