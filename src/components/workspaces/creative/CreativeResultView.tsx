import { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Play,
  PlusCircle,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type { BatchAuditFilter } from '../../../hooks/useToolsActions';
import type { CreativeResultItem } from '../../../types/domain';
import type { AuditFixMode, CoachIssue, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { checkNeisWarnings, getNeisByteLength } from '../../../utils/neis';
import { BatchAuditBar } from '../../common/BatchAuditBar';
import { FinalStoragePane } from '../../common/FinalStoragePane';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { SentenceDiffBar } from '../../common/SentenceDiffBar';

interface CreativeResultViewProps {
  creativeResults: CreativeResultItem[];
  tempCreativeResults: CreativeResultItem[];
  creativeDuplicates: Record<string | number, DuplicateInfo>;
  tempCreativeDuplicates: Record<string | number, DuplicateInfo>;
  byteLimit: number;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isFixingBatch: boolean;
  batchFixFilter?: BatchAuditFilter | null;
  remainingToResume: number;
  onResumeGenerate: () => void;
  onBatchFix: () => void;
  onBatchFixSanitize?: () => void;
  onBatchFixDedup?: () => void;
  onBatchFixTempSanitize?: () => void;
  onBatchFixTempDedup?: () => void;
  onAddMore: (count: number) => void;
  onMergeToTemp: () => void;
  onClearTemp: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onEditChange: (id: string | number, text: string) => void;
  onToggleEdit: (id: string | number) => void;
  onRegenerate: (id: string | number) => void;
  onDelete: (id: string | number) => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[]; coachIssues?: CoachIssue[] },
  ) => void;
  onUpdateCreativeText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportRawExcel: () => void;
  onExportRawHwp: () => void;
  onExportTempExcel: () => void;
  onExportTempHwp: () => void;
}

export function CreativeResultView({
  creativeResults,
  tempCreativeResults,
  creativeDuplicates,
  tempCreativeDuplicates,
  byteLimit,
  copiedIds,
  busyAuditId,
  isGenerating,
  isFixingBatch,
  batchFixFilter = null,
  remainingToResume,
  onResumeGenerate,
  onBatchFix,
  onBatchFixSanitize,
  onBatchFixDedup,
  onBatchFixTempSanitize,
  onBatchFixTempDedup,
  onAddMore,
  onMergeToTemp,
  onClearTemp,
  onCopy,
  onEditChange,
  onToggleEdit,
  onRegenerate,
  onDelete,
  onAuditFix,
  onUpdateCreativeText,
  onUpdateTempText,
  onExportRawExcel,
  onExportRawHwp,
  onExportTempExcel,
  onExportTempHwp,
}: CreativeResultViewProps) {
  const [additionalCount, setAdditionalCount] = useState(1);
  const [onlyIssues, setOnlyIssues] = useState(false);

  const visibleResults = useMemo(() => {
    if (!onlyIssues) return creativeResults;
    return creativeResults.filter((r) => {
      if (r.isBlank) return false;
      return (
        getNeisByteLength(r.text) > byteLimit ||
        checkNeisWarnings(r.text).length > 0 ||
        Boolean(creativeDuplicates[r.id])
      );
    });
  }, [creativeResults, onlyIssues, byteLimit, creativeDuplicates]);

  return (
    <div className="space-y-4">
      {remainingToResume > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-800 dark:text-amber-200">
            미완료 학생 {remainingToResume}명이 남아 있습니다. 이미 완료된 기록은 보존됩니다.
          </span>
          <button
            type="button"
            onClick={onResumeGenerate}
            disabled={isGenerating}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Play size={12} />
            <span>남은 {remainingToResume}명 이어서 생성</span>
          </button>
        </div>
      )}

      <BatchAuditBar
        items={creativeResults}
        byteLimit={byteLimit}
        duplicates={creativeDuplicates}
        onlyIssues={onlyIssues}
        isFixingBatch={isFixingBatch}
        batchFixFilter={batchFixFilter}
        onToggleOnlyIssues={setOnlyIssues}
        onBatchFix={onBatchFix}
        onBatchFixSanitize={onBatchFixSanitize}
        onBatchFixDedup={onBatchFixDedup}
      />

      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="surface-subtle flex items-center gap-2 px-3 py-1.5 rounded-xl border">
          <input
            type="number"
            min={1}
            max={10}
            value={additionalCount}
            onChange={(e) => setAdditionalCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="surface-input w-12 text-center border rounded-lg text-xs font-bold p-1"
          />
          <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">개 추가</span>
          <button
            type="button"
            onClick={() => onAddMore(additionalCount)}
            disabled={isGenerating}
            className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-lg cursor-pointer"
            title="추가 생성"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={18} />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportRawExcel}
            className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet size={15} />
            <span>엑셀(.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onExportRawHwp}
            className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 cursor-pointer"
          >
            <Download size={15} />
            <span>한글(.hwpx)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">1. 생성된 활동 기록</h3>
            <button
              type="button"
              onClick={onMergeToTemp}
              className="bg-rose-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs hover:bg-rose-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownCircle size={15} />
              <span>통합 보관함으로 합치기</span>
            </button>
          </div>
          <div className="surface-subtle space-y-3 max-h-[560px] overflow-y-auto pr-1 p-3.5 rounded-2xl border">
            {visibleResults.length > 0 ? (
              visibleResults.map((r, idx) => {
                const copyKey = `cre_${r.id}`;
                const isCopied = Boolean(copiedIds[copyKey]);
                return (
                  <div key={r.id} className="surface-card group p-3.5 rounded-xl border shadow-xs">
                    {r.isBlank ? (
                      <p className="text-xs font-semibold text-slate-400">전학생 · 빈칸</p>
                    ) : r.isEditing ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          className="surface-input w-full p-2.5 border rounded-xl text-sm"
                          value={r.text}
                          onChange={(e) => onEditChange(r.id, e.target.value)}
                          rows={4}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => onToggleEdit(r.id)}
                            className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-emerald-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Save size={12} />
                            <span>저장</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-[11px] bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 px-2.5 py-0.5 rounded-full font-bold">
                            {r.studentNo ?? idx + 1}번
                          </span>
                          <div className="flex gap-1 sm:opacity-65 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onCopy(r.text, copyKey)}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isCopied
                                  ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                  : 'text-slate-400 hover:text-rose-600'
                              }`}
                              title="복사"
                            >
                              {isCopied ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRegenerate(r.id)}
                              disabled={r.isLoading}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="재생성"
                            >
                              {r.isLoading ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <RefreshCw size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleEdit(r.id)}
                              className="p-1.5 text-slate-400 hover:text-sky-600 rounded-lg cursor-pointer"
                              title="수정"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(r.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="삭제"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <HighlightedNeisText
                          text={r.text}
                          onQuickSanitize={() =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'sanitize',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { warnings: checkNeisWarnings(r.text) },
                            )
                          }
                        />
                        <NeisMetaBar
                          text={r.text}
                          byteLimit={byteLimit}
                          dupInfo={creativeDuplicates[r.id]}
                          isBusy={busyAuditId === `cre_${r.id}`}
                          onShorten={() =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'shorten',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { byteLimit },
                            )
                          }
                          onSanitize={(warns) =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'sanitize',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { warnings: warns },
                            )
                          }
                          onRewriteDup={() =>
                            onAuditFix(`cre_${r.id}`, r.text, 'dedup', (fixed) =>
                              onUpdateCreativeText(r.id, fixed),
                            )
                          }
                          onCoachUpgrade={(issues) =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'coach',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { coachIssues: issues },
                            )
                          }
                        />
                        <SentenceDiffBar
                          historyKey={`cre_${r.id}`}
                          currentText={r.text}
                          onRestore={(prevText) => onUpdateCreativeText(r.id, prevText)}
                        />
                      </>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-center text-slate-400 py-14 text-sm">
                {onlyIssues
                  ? '검수가 필요한 문장이 없습니다.'
                  : '1단계 활동 구성 화면에서 기록을 먼저 작성해주세요.'}
              </p>
            )}
          </div>
        </div>

        <FinalStoragePane
          items={tempCreativeResults}
          duplicates={tempCreativeDuplicates}
          byteLimit={byteLimit}
          accentTone="rose"
          keyPrefix="tc"
          emptyText={"왼쪽에서 '통합 보관함으로 합치기'를 누르면\n학생별 활동 기록이 차례대로 모입니다."}
          copiedIds={copiedIds}
          busyAuditId={busyAuditId}
          isFixingBatch={isFixingBatch}
          batchFixFilter={batchFixFilter}
          onClear={onClearTemp}
          onCopy={onCopy}
          onAuditFix={onAuditFix}
          onBatchFixSanitize={onBatchFixTempSanitize}
          onBatchFixDedup={onBatchFixTempDedup}
          onUpdateText={onUpdateTempText}
          onExportExcel={onExportTempExcel}
          onExportHwp={onExportTempHwp}
        />
      </div>
    </div>
  );
}
