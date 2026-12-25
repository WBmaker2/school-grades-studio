import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  PlusCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import type { BehaviorResultItem, BehaviorSummaryLevels } from '../../../types/domain';
import type { AuditFixMode, CoachIssue, NeisWarning } from '../../../types/neis';
import { checkNeisWarnings } from '../../../utils/neis';
import { calculateRows } from '../../../utils/text';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { SentenceDiffBar } from '../../common/SentenceDiffBar';

interface BehaviorResultViewProps {
  results: BehaviorResultItem[];
  combinedResult: string;
  summaryLevels: BehaviorSummaryLevels;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isRegeneratingSummary: boolean;
  onAddMore: (count: number) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
  onChangeSentence: (id: string | number, text: string) => void;
  onCombine: (selectedIds?: Array<string | number>) => void;
  onRefreshSentence: (id: string | number, text: string) => void;
  onCopy: (text: string, trackId?: string) => void;
  onDeleteSentence: (id: string | number) => void;
  onChangeCombined: (text: string) => void;
  onChangeSummaryLevels: (next: BehaviorSummaryLevels) => void;
  onRegenerateSummary: () => void;
  onBackToSetup: () => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[]; coachIssues?: CoachIssue[] },
  ) => void;
  onApplySentenceAudit: (id: string | number, fixed: string) => void;
}

export function BehaviorResultView({
  results,
  combinedResult,
  summaryLevels,
  copiedIds,
  busyAuditId,
  isGenerating,
  isRegeneratingSummary,
  onAddMore,
  onExportExcel,
  onExportHwp,
  onChangeSentence,
  onCombine,
  onRefreshSentence,
  onCopy,
  onDeleteSentence,
  onChangeCombined,
  onChangeSummaryLevels,
  onRegenerateSummary,
  onBackToSetup,
  onAuditFix,
  onApplySentenceAudit,
}: BehaviorResultViewProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const [additionalCount, setAdditionalCount] = useState(1);
  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});

  const selectedIds = useMemo(
    () => results.filter((r) => !excludedIds[String(r.id)]).map((r) => r.id),
    [results, excludedIds],
  );

  const toggleSelect = (id: string | number) => {
    const key = String(id);
    setExcludedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="surface-subtle flex items-center gap-2 px-3 py-1.5 rounded-xl border">
          <input
            type="number"
            min={1}
            max={5}
            value={additionalCount}
            onChange={(e) => setAdditionalCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="surface-input w-12 text-center border rounded-lg text-xs font-bold p-1"
          />
          <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">개 추가</span>
          <button
            type="button"
            onClick={() => onAddMore(additionalCount)}
            disabled={isGenerating}
            className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 rounded-lg cursor-pointer"
            title="추가 생성"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={18} />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet size={15} />
            <span>엑셀(.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onExportHwp}
            className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 cursor-pointer"
          >
            <Download size={15} />
            <span>한글(.hwpx)</span>
          </button>
        </div>
      </div>

      <div className="surface-subtle space-y-2.5 max-h-[380px] overflow-y-auto pr-1 p-4 rounded-2xl border">
        {results.length > 0 ? (
          results.map((r, idx) => {
            const copyKey = `beh_${r.id}`;
            const isCopied = Boolean(copiedIds[copyKey]);
            const isSelected = !excludedIds[String(r.id)];
            const hasNeisWarn = checkNeisWarnings(r.text, customRules).length > 0;
            return (
              <div
                key={r.id}
                className={`surface-card p-3 rounded-xl shadow-xs border transition-opacity ${
                  isSelected
                    ? 'border-emerald-300/70 dark:border-emerald-800/70'
                    : 'opacity-55 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  <label
                    className="mt-1 flex items-center cursor-pointer flex-shrink-0"
                    title={isSelected ? '종합의견 합치기에 포함됨' : '종합의견 합치기에서 제외됨'}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(r.id)}
                      aria-label={`${idx + 1}번 문장 선택`}
                      className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                    />
                  </label>
                  <div className="flex-grow min-w-0 space-y-1.5">
                    <textarea
                      value={r.text}
                      onChange={(e) => onChangeSentence(r.id, e.target.value)}
                      className="w-full border-none resize-none text-sm leading-6 focus:ring-0 bg-transparent text-slate-800 dark:text-slate-100"
                      rows={calculateRows(r.text)}
                    />
                    {hasNeisWarn && (
                      <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 px-2.5 py-1.5 text-xs">
                        <HighlightedNeisText
                          text={r.text}
                          className="text-xs leading-relaxed text-slate-800 dark:text-slate-100"
                          onQuickSanitize={() =>
                            onAuditFix(
                              `beh_${r.id}`,
                              r.text,
                              'sanitize',
                              (fixed) => onApplySentenceAudit(r.id, fixed),
                              { warnings: checkNeisWarnings(r.text, customRules) },
                            )
                          }
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRefreshSentence(r.id, r.text)}
                    disabled={r.isLoading}
                    className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 disabled:opacity-50 cursor-pointer"
                    title="표현 바꾸기"
                  >
                    {r.isLoading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(r.text, copyKey)}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      isCopied
                        ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                        : 'text-slate-400 hover:text-emerald-600'
                    }`}
                    title="복사"
                  >
                    {isCopied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSentence(r.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="삭제"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <NeisMetaBar
                  text={r.text}
                  byteLimit={1500}
                  isBusy={busyAuditId === `beh_${r.id}`}
                  onSanitize={(warns) =>
                    onAuditFix(
                      `beh_${r.id}`,
                      r.text,
                      'sanitize',
                      (fixed) => onApplySentenceAudit(r.id, fixed),
                      { warnings: warns },
                    )
                  }
                  onCoachUpgrade={(issues) =>
                    onAuditFix(
                      `beh_${r.id}`,
                      r.text,
                      'coach',
                      (fixed) => onApplySentenceAudit(r.id, fixed),
                      { coachIssues: issues },
                    )
                  }
                />
                <SentenceDiffBar
                  historyKey={`beh_${r.id}`}
                  currentText={r.text}
                  onRestore={(prevText) => onApplySentenceAudit(r.id, prevText)}
                />
              </div>
            );
          })
        ) : (
          <p className="text-center text-slate-400 py-10 text-sm">
            1단계 관찰 입력 화면에서 행동발달 평어를 먼저 만들어주세요.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          체크한 문장만 종합의견으로 합칩니다 ({selectedIds.length} / {results.length} 선택)
        </span>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={() => onCombine(selectedIds)}
          className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-pointer"
        >
          <CheckCircle2 size={15} />
          <span>
            선택 문장 하나로 이어 붙이기 ({selectedIds.length}/{results.length})
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">행동발달 종합의견 (완성본)</h3>
        <div className="flex flex-wrap items-end gap-2 bg-emerald-50/60 dark:bg-emerald-950/35 p-2.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/70">
          {(['학습', '인성', '교우관계'] as const).map((dim) => (
            <div key={dim} className="flex flex-col">
              <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 mb-1 ml-0.5">
                {dim}
              </span>
              <select
                value={summaryLevels[dim]}
                onChange={(e) => onChangeSummaryLevels({ ...summaryLevels, [dim]: e.target.value })}
                className="surface-input text-xs border rounded-lg px-2 py-1.5 cursor-pointer font-semibold"
              >
                {['매우우수', '우수', '보통', '노력요함'].map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <button
            type="button"
            onClick={onRegenerateSummary}
            disabled={isRegeneratingSummary}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-lg font-bold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
          >
            {isRegeneratingSummary ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <RefreshCw size={13} />
            )}
            <span>영역 수준 맞춰 새로 쓰기</span>
          </button>
        </div>
      </div>

      <div className="surface-subtle p-4 sm:p-5 rounded-2xl border space-y-2.5">
        {combinedResult.trim() && (
          <div className="surface-card rounded-xl border p-3">
            <HighlightedNeisText
              text={combinedResult}
              onQuickSanitize={() =>
                onAuditFix('beh_summary', combinedResult, 'sanitize', onChangeCombined)
              }
            />
          </div>
        )}
        <textarea
          value={combinedResult}
          onChange={(e) => onChangeCombined(e.target.value)}
          className="surface-input w-full border rounded-xl p-3 neis-prose resize-y h-[135px]"
          placeholder="이어 붙인 종합의견 문단이 여기에 표시됩니다."
        />
        <NeisMetaBar
          text={combinedResult}
          byteLimit={1500}
          isBusy={busyAuditId === 'beh_summary'}
          onShorten={() =>
            onAuditFix('beh_summary', combinedResult, 'shorten', onChangeCombined, {
              byteLimit: 1500,
            })
          }
          onSanitize={(warns) =>
            onAuditFix('beh_summary', combinedResult, 'sanitize', onChangeCombined, {
              warnings: warns,
            })
          }
          onCoachUpgrade={(issues) =>
            onAuditFix('beh_summary', combinedResult, 'coach', onChangeCombined, {
              coachIssues: issues,
            })
          }
        />
        <SentenceDiffBar
          historyKey="beh_summary"
          currentText={combinedResult}
          onRestore={onChangeCombined}
        />
        <div className="flex justify-end mt-3 gap-2">
          <button
            type="button"
            onClick={onBackToSetup}
            className="nav-utility-btn px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            입력 화면으로
          </button>
          <button
            type="button"
            onClick={() => onCopy(combinedResult, 'beh_summary_copy')}
            className="bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-600 dark:hover:bg-indigo-500 flex items-center gap-1.5 cursor-pointer"
          >
            {copiedIds['beh_summary_copy'] ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedIds['beh_summary_copy'] ? '복사 완료' : '전체 복사'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
