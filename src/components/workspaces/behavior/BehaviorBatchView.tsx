import { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useUiStore } from '../../../stores/useUiStore';
import { resizeBehaviorBatchRows } from '../../../stores/workspaceDefaults';
import type { BehaviorBatchResultItem, BehaviorBatchRow } from '../../../types/domain';
import type { AuditFixMode, CoachIssue, NeisWarning } from '../../../types/neis';
import { analyzeDuplicates, checkNeisWarnings } from '../../../utils/neis';
import { parseBehaviorBatchTsv } from '../../../utils/tsvParser';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { QuickCopyList } from '../../common/QuickCopyList';
import { SentenceDiffBar } from '../../common/SentenceDiffBar';
import { BehaviorBatchToolbar } from './BehaviorBatchToolbar';

interface BehaviorBatchViewProps {
  rows: BehaviorBatchRow[];
  results: BehaviorBatchResultItem[];
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  onChangeRows: (next: BehaviorBatchRow[]) => void;
  onGenerateBatch: (resume: boolean) => void;
  onUpdateResultText: (id: string, text: string) => void;
  onCopy: (text: string, trackId?: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[]; coachIssues?: CoachIssue[] },
  ) => void;
}

const LEVEL_OPTS = ['매우우수', '우수', '보통', '노력요함'];

export function BehaviorBatchView({
  rows,
  results,
  copiedIds,
  busyAuditId,
  isGenerating,
  onChangeRows,
  onGenerateBatch,
  onUpdateResultText,
  onCopy,
  onExportExcel,
  onExportHwp,
  onAuditFix,
}: BehaviorBatchViewProps) {
  const [quickCopyMode, setQuickCopyMode] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const setToast = useUiStore((s) => s.setToast);

  const duplicates = useMemo(
    () => analyzeDuplicates(results, (it) => `${it.studentNo}번`),
    [results],
  );

  const remainingCount = useMemo(() => {
    const done = new Set(results.map((r) => r.studentNo));
    return rows.filter((r) => !done.has(r.studentNo)).length;
  }, [rows, results]);

  const updateRow = (idx: number, patch: Partial<BehaviorBatchRow>) => {
    onChangeRows(rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const fillColumnLevel = (field: 'personality' | 'learning' | 'social', val: string) => {
    if (!val) return;
    onChangeRows(rows.map((r) => ({ ...r, [field]: val })));
  };

  const handleResizeRows = (targetSize: number) => {
    onChangeRows(resizeBehaviorBatchRows(rows, targetSize));
  };

  const handleApplyPaste = () => {
    const parsed = parseBehaviorBatchTsv(pasteDraft);
    if (parsed.rows.length === 0) {
      setToast({ type: 'error', message: '붙여넣은 내용에서 학생 행을 찾지 못했습니다.' });
      return;
    }
    onChangeRows(parsed.rows);
    setPasteDraft('');
    setShowPasteBox(false);
    setToast({
      type: 'success',
      message: parsed.strippedNameColumn
        ? `학생 ${parsed.rows.length}명 데이터를 불러왔습니다. (성명 열은 개인정보 보호를 위해 자동 제외됨)`
        : `엑셀·시트에서 학생 ${parsed.rows.length}명 데이터를 채웠습니다.`,
    });
  };

  return (
    <div className="space-y-5">
      <div className="surface-subtle rounded-2xl border p-4 space-y-3">
        <BehaviorBatchToolbar
          rowCount={rows.length}
          showPasteBox={showPasteBox}
          pasteDraft={pasteDraft}
          onTogglePasteBox={() => setShowPasteBox((v) => !v)}
          onChangePasteDraft={setPasteDraft}
          onApplyPaste={handleApplyPaste}
          onResize={handleResizeRows}
        />

        <p className="sm:hidden text-[11px] text-slate-500 dark:text-slate-400">
          표가 넓을 경우 좌우로 밀어 ‘관찰 메모’ 열을 입력할 수 있습니다.
        </p>

        <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[560px] text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2 px-2 text-center w-12 whitespace-nowrap">번호</th>
                {([
                  ['personality', '인성'],
                  ['learning', '학습'],
                  ['social', '교우'],
                ] as const).map(([field, label]) => (
                  <th key={field} className="py-1.5 px-1.5 text-left w-28 whitespace-nowrap">
                    <div className="flex items-center gap-1 whitespace-nowrap">
                      <span>{label}</span>
                      <select
                        defaultValue=""
                        aria-label={`${label} 일괄 변경`}
                        onChange={(e) => {
                          fillColumnLevel(field, e.target.value);
                          e.target.value = '';
                        }}
                        className="bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded px-1 py-0.5 text-[10px] font-semibold cursor-pointer"
                      >
                        <option value="">일괄</option>
                        {LEVEL_OPTS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </th>
                ))}
                <th className="py-2 px-2 text-left min-w-[160px] whitespace-nowrap">관찰 메모 (선택)</th>
                <th className="py-2 px-1.5 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70 bg-[var(--bg-card)]">
              {rows.map((row, idx) => (
                <tr key={`${row.studentNo}_${idx}`}>
                  <td className="py-1.5 px-2 text-center font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                    {row.studentNo}번
                  </td>
                  {(['personality', 'learning', 'social'] as const).map((field) => (
                    <td key={field} className="py-1.5 px-1">
                      <select
                        value={row[field]}
                        onChange={(e) => updateRow(idx, { [field]: e.target.value })}
                        className="surface-input w-full px-1.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                      >
                        {LEVEL_OPTS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                  ))}
                  <td className="py-1.5 px-1.5">
                    <input
                      type="text"
                      value={row.memo}
                      onChange={(e) => updateRow(idx, { memo: e.target.value })}
                      placeholder="예: 발표 적극적, 친구 배려"
                      className="surface-input w-full px-2 py-1 rounded-lg border text-[11px]"
                    />
                  </td>
                  <td className="py-1.5 px-1 text-center">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onChangeRows(rows.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                        title="행 삭제"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {results.length > 0 && remainingCount > 0 && (
            <button
              type="button"
              onClick={() => onGenerateBatch(true)}
              disabled={isGenerating}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Play size={14} />
              <span>미완료 {remainingCount}명 이어서 생성</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onGenerateBatch(false)}
            disabled={isGenerating || rows.length === 0}
            className="bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            <span>{rows.length}명 행동발달 일괄 생성</span>
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              학급 행동발달 결과 ({results.length}명)
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickCopyMode((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                  quickCopyMode ? 'bg-emerald-700 text-white border-emerald-700' : 'nav-utility-btn'
                }`}
              >
                <ClipboardCheck size={13} />
                <span>나이스 빠른 복사</span>
              </button>
              <button
                type="button"
                onClick={onExportExcel}
                className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
              >
                <FileSpreadsheet size={14} />
                <span>엑셀(.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={onExportHwp}
                className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border border-sky-200 dark:border-sky-800 cursor-pointer"
              >
                <Download size={14} />
                <span>한글(.hwpx)</span>
              </button>
            </div>
          </div>

          <div className="surface-subtle p-3.5 rounded-2xl border max-h-[520px] overflow-y-auto space-y-2.5">
            {quickCopyMode ? (
              <QuickCopyList
                items={results.map((r) => ({
                  key: r.id,
                  copyKey: `bb_copy_${r.id}`,
                  studentNo: r.studentNo,
                  text: r.text,
                }))}
                byteLimit={1500}
                copiedIds={copiedIds}
                accentTone="emerald"
                onCopySingle={(t, key) => onCopy(t, key)}
                onCopyAll={() =>
                  onCopy(results.map((r) => `${r.studentNo}번\t${r.text}`).join('\n'), 'bb_all')
                }
              />
            ) : (
              results.map((r) => {
                const copyKey = `bb_copy_${r.id}`;
                const isCopied = Boolean(copiedIds[copyKey]);
                return (
                  <div key={r.id} className="surface-card group p-3.5 rounded-xl border space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {r.studentNo}번
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopy(r.text, copyKey)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          isCopied
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-200'
                            : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isCopied ? <Check size={13} /> : <Copy size={13} />}
                        <span>{isCopied ? '복사됨' : '복사'}</span>
                      </button>
                    </div>
                    <HighlightedNeisText
                      text={r.text}
                      onQuickSanitize={() =>
                        onAuditFix(
                          `bb_${r.id}`,
                          r.text,
                          'sanitize',
                          (fixed) => onUpdateResultText(r.id, fixed),
                          { warnings: checkNeisWarnings(r.text) },
                        )
                      }
                    />
                    <NeisMetaBar
                      text={r.text}
                      byteLimit={1500}
                      dupInfo={duplicates[r.id]}
                      isBusy={busyAuditId === `bb_${r.id}`}
                      onShorten={() =>
                        onAuditFix(`bb_${r.id}`, r.text, 'shorten', (fixed) =>
                          onUpdateResultText(r.id, fixed),
                        )
                      }
                      onSanitize={(warns) =>
                        onAuditFix(
                          `bb_${r.id}`,
                          r.text,
                          'sanitize',
                          (fixed) => onUpdateResultText(r.id, fixed),
                          { warnings: warns },
                        )
                      }
                      onRewriteDup={() =>
                        onAuditFix(`bb_${r.id}`, r.text, 'dedup', (fixed) =>
                          onUpdateResultText(r.id, fixed),
                        )
                      }
                      onCoachUpgrade={(issues) =>
                        onAuditFix(
                          `bb_${r.id}`,
                          r.text,
                          'coach',
                          (fixed) => onUpdateResultText(r.id, fixed),
                          { coachIssues: issues },
                        )
                      }
                    />
                    <SentenceDiffBar
                      historyKey={`bb_${r.id}`}
                      currentText={r.text}
                      onRestore={(prevText) => onUpdateResultText(r.id, prevText)}
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
