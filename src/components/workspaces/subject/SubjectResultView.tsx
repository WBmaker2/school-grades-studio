import { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  Copy,
  Edit3,
  Loader2,
  Play,
  PlusCircle,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type { BatchAuditFilter } from '../../../hooks/useToolsActions';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import type { SubjectResultItem } from '../../../types/domain';
import type { AuditFixMode, CoachIssue, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { levelTone } from '../../../utils/evalLevels';
import { checkNeisWarnings, getNeisByteLength } from '../../../utils/neis';
import { BatchAuditBar } from '../../common/BatchAuditBar';
import { FinalStoragePane } from '../../common/FinalStoragePane';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { SentenceDiffBar } from '../../common/SentenceDiffBar';

interface SubjectResultViewProps {
  subjectResults: SubjectResultItem[];
  tempSubjectResults: SubjectResultItem[];
  subjectDuplicates: Record<string | number, DuplicateInfo>;
  tempSubjectDuplicates: Record<string | number, DuplicateInfo>;
  activeEvalIndices: number[];
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isFixingBatch: boolean;
  batchFixFilter: BatchAuditFilter | null;
  regeneratingPosition: number | null;
  regeneratingStudentStep: { current: number; total: number } | null;
  canResume: boolean;
  onResumeGenerate: () => void;
  onRegenerateAll: () => void;
  onRegenerateStudent: (position: number) => void;
  onBatchFix: () => void;
  onBatchFixSanitize: () => void;
  onBatchFixDedup: () => void;
  onBatchFixTempSanitize: () => void;
  onBatchFixTempDedup: () => void;
  onAddMore: (count: number) => void;
  onResetCopied: () => void;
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
  onUpdateSubjectText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
}

export function SubjectResultView({
  subjectResults,
  tempSubjectResults,
  subjectDuplicates,
  tempSubjectDuplicates,
  activeEvalIndices,
  copiedIds,
  busyAuditId,
  isGenerating,
  isFixingBatch,
  batchFixFilter,
  regeneratingPosition,
  regeneratingStudentStep,
  canResume,
  onResumeGenerate,
  onRegenerateAll,
  onRegenerateStudent,
  onBatchFix,
  onBatchFixSanitize,
  onBatchFixDedup,
  onBatchFixTempSanitize,
  onBatchFixTempDedup,
  onAddMore,
  onResetCopied,
  onMergeToTemp,
  onClearTemp,
  onCopy,
  onEditChange,
  onToggleEdit,
  onRegenerate,
  onDelete,
  onAuditFix,
  onUpdateSubjectText,
  onUpdateTempText,
  onExportExcel,
  onExportHwp,
}: SubjectResultViewProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const [additionalCount, setAdditionalCount] = useState(1);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [paneView, setPaneView] = useState<'both' | 'list' | 'storage'>('both');

  const visibleResults = useMemo(() => {
    if (!onlyIssues) return subjectResults;
    return subjectResults.filter((r) => {
      if (r.isBlank) return false;
      return (
        getNeisByteLength(r.text) > 1500 ||
        checkNeisWarnings(r.text, customRules).length > 0 ||
        Boolean(subjectDuplicates[r.id])
      );
    });
  }, [subjectResults, onlyIssues, subjectDuplicates, customRules]);

  const groups = useMemo(() => {
    const out: Array<{ key: string; position: number | null; items: SubjectResultItem[] }> = [];
    const map = new Map<number, { key: string; position: number; items: SubjectResultItem[] }>();
    visibleResults.forEach((r) => {
      if (r.position === undefined || r.position === null) {
        out.push({ key: `x_${r.id}`, position: null, items: [r] });
      } else {
        if (!map.has(r.position)) {
          const g = { key: `p_${r.position}`, position: r.position, items: [] };
          map.set(r.position, g);
          out.push(g);
        }
        map.get(r.position)!.items.push(r);
      }
    });
    return out;
  }, [visibleResults]);

  const hasMultipleItems = useMemo(
    () =>
      activeEvalIndices.length > 1 ||
      subjectResults.some(
        (x) => x.itemIndex !== undefined && x.itemIndex !== subjectResults[0]?.itemIndex,
      ),
    [subjectResults, activeEvalIndices.length],
  );

  const presentIndicesByPos = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const r of subjectResults) {
      if (r.isBlank || r.position === undefined || r.position === null) continue;
      if (r.itemIndex === undefined) continue;
      if (!map.has(r.position)) map.set(r.position, new Set());
      map.get(r.position)!.add(r.itemIndex);
    }
    return map;
  }, [subjectResults]);

  const isAnyBusy = isGenerating || isFixingBatch || regeneratingPosition !== null;

  return (
    <div className="space-y-4">
      {canResume && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-amber-800 dark:text-amber-200">
            이전 대량 생성이 중단되었습니다. 완료된 문장은 유지되어 있으며 남은 구간만 이어서 생성할 수 있습니다.
          </span>
          <button
            type="button"
            onClick={onResumeGenerate}
            disabled={isGenerating}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Play size={12} />
            <span>이어서 생성하기</span>
          </button>
        </div>
      )}

      <BatchAuditBar
        items={subjectResults}
        byteLimit={1500}
        duplicates={subjectDuplicates}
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
            disabled={isAnyBusy}
            className="p-1 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 rounded-lg cursor-pointer disabled:opacity-50"
            title="추가 생성"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={18} />}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRegenerateAll}
            disabled={isAnyBusy}
            className="px-3 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="1단계 기준 입력 내용으로 전체 교과 평어를 처음부터 새로 생성"
          >
            {isGenerating ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            <span>평어 전체 새로 생성</span>
          </button>
          <button
            type="button"
            onClick={onResetCopied}
            className="nav-utility-btn text-xs font-semibold px-3 py-1.5 rounded-xl cursor-pointer"
          >
            복사 체크 비우기
          </button>
        </div>
      </div>

      <div className="xl:hidden flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="결과 패널 보기 전환"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 gap-1 text-xs font-bold"
        >
          {(
            [
              { id: 'both', label: '함께 보기' },
              { id: 'list', label: `생성 목록 (${subjectResults.length})` },
              { id: 'storage', label: `통합 보관함 (${tempSubjectResults.length})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPaneView(opt.id)}
              aria-pressed={paneView === opt.id}
              className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                paneView === opt.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className={`space-y-3 ${paneView === 'storage' ? 'hidden xl:block' : ''}`}>
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              1. 생성된 평어 목록 (번호순)
            </h3>
            <button
              type="button"
              onClick={onMergeToTemp}
              className="bg-indigo-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs hover:bg-indigo-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownCircle size={15} />
              <span>통합 보관함으로 합치기</span>
            </button>
          </div>

          <div className="surface-subtle space-y-3 max-h-[560px] overflow-y-auto pr-1 p-3.5 rounded-2xl border">
            {groups.length > 0 ? (
              groups.map((group) => {
                const pos = group.position;
                const presentSet = pos !== null ? presentIndicesByPos.get(pos) : undefined;
                const missingEvalCount =
                  pos !== null && activeEvalIndices.length > 0
                    ? activeEvalIndices.filter((idx) => !presentSet?.has(idx)).length
                    : 0;
                const isStudentRegenerating = pos !== null && regeneratingPosition === pos;

                return (
                  <div key={group.key} className="surface-card rounded-2xl border shadow-xs p-3.5 space-y-2.5">
                    {pos !== null && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold">
                            {pos + 1}번
                          </span>
                          {missingEvalCount > 0 && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 text-[10.5px] font-bold"
                              title={`설정된 평가요소 ${activeEvalIndices.length}개 중 ${missingEvalCount}개가 비어 있습니다. '평어 새로 생성'을 누르면 누락 없이 모두 생성됩니다.`}
                            >
                              평가요소 {missingEvalCount}개 누락
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRegenerateStudent(pos)}
                          disabled={isAnyBusy}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-50 cursor-pointer"
                          title={`${pos + 1}번 학생의 모든 평가요소 평어를 빠짐없이 새로 생성`}
                        >
                          {isStudentRegenerating ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <RefreshCw size={12} />
                          )}
                          <span>
                            {isStudentRegenerating
                              ? regeneratingStudentStep && regeneratingStudentStep.total > 1
                                ? `생성 중 (${regeneratingStudentStep.current}/${regeneratingStudentStep.total})...`
                                : '생성 중...'
                              : '평어 새로 생성'}
                          </span>
                        </button>
                      </div>
                    )}
                    {group.items.map((r) => {
                    const copyKey = `subj_${r.id}`;
                    const isCopied = Boolean(copiedIds[copyKey]);
                    return (
                      <div key={r.id} className="surface-subtle group p-3 rounded-xl border">
                        {r.isBlank ? (
                          <p className="text-xs font-semibold text-slate-400">전학생 · 빈칸</p>
                        ) : r.isEditing ? (
                          <div className="flex flex-col gap-2">
                            <textarea
                              className="surface-input w-full p-2.5 border rounded-xl text-sm"
                              value={r.text}
                              onChange={(e) => onEditChange(r.id, e.target.value)}
                              rows={3}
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
                            <div className="flex justify-between items-start mb-1.5 gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${levelTone(
                                    r.levelId || r.level,
                                  )}`}
                                >
                                  {r.level}
                                </span>
                                {r.itemLabel && hasMultipleItems && (
                                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200">
                                    {r.itemLabel}
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-1 flex-shrink-0 sm:opacity-65 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => onCopy(r.text, copyKey)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isCopied
                                      ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                      : 'text-slate-400 hover:text-indigo-600'
                                  }`}
                                  title="복사"
                                >
                                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRegenerate(r.id)}
                                  disabled={r.isLoading}
                                  className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg cursor-pointer"
                                  title="다른 표현으로 재작성"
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
                                  title="직접 수정"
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
                                  `subj_${r.id}`,
                                  r.text,
                                  'sanitize',
                                  (fixed) => onUpdateSubjectText(r.id, fixed),
                                  { warnings: checkNeisWarnings(r.text, customRules) },
                                )
                              }
                            />
                            <NeisMetaBar
                              text={r.text}
                              byteLimit={1500}
                              dupInfo={subjectDuplicates[r.id]}
                              isBusy={busyAuditId === `subj_${r.id}`}
                              onShorten={() =>
                                onAuditFix(`subj_${r.id}`, r.text, 'shorten', (fixed) =>
                                  onUpdateSubjectText(r.id, fixed),
                                )
                              }
                              onSanitize={(warns) =>
                                onAuditFix(
                                  `subj_${r.id}`,
                                  r.text,
                                  'sanitize',
                                  (fixed) => onUpdateSubjectText(r.id, fixed),
                                  { warnings: warns },
                                )
                              }
                              onRewriteDup={() =>
                                onAuditFix(`subj_${r.id}`, r.text, 'dedup', (fixed) =>
                                  onUpdateSubjectText(r.id, fixed),
                                )
                              }
                              onCoachUpgrade={(issues) =>
                                onAuditFix(
                                  `subj_${r.id}`,
                                  r.text,
                                  'coach',
                                  (fixed) => onUpdateSubjectText(r.id, fixed),
                                  { coachIssues: issues },
                                )
                              }
                            />
                            <SentenceDiffBar
                              historyKey={`subj_${r.id}`}
                              currentText={r.text}
                              onRestore={(prevText) => onUpdateSubjectText(r.id, prevText)}
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                  </div>
                );
              })
            ) : (
              <p className="text-center text-slate-400 py-14 text-sm">
                {onlyIssues
                  ? '검수가 필요한 문장이 없습니다.'
                  : '1단계 기준 입력에서 문장을 생성하거나 추가 생성 버튼을 눌러주세요.'}
              </p>
            )}
          </div>
        </div>

        <div className={paneView === 'list' ? 'hidden xl:block' : ''}>
          <FinalStoragePane
            items={tempSubjectResults}
            duplicates={tempSubjectDuplicates}
            byteLimit={1500}
            accentTone="emerald"
            keyPrefix="ts"
            emptyText={"왼쪽에서 '통합 보관함으로 합치기'를 누르면\n학생별 평어가 번호순으로 이어집니다."}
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
            onExportExcel={onExportExcel}
            onExportHwp={onExportHwp}
          />
        </div>
      </div>
    </div>
  );
}
