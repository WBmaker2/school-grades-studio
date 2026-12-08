import { memo, useMemo, useState } from 'react';
import type { AuditIssue, SummarySheetRecord } from '../../../types/audit';
import type { AuditFixMode } from '../../../types/neis';
import { getNeisByteLength } from '../../../utils/neis';
import { computeCharAwareDiff } from '../../../utils/summaryAutoFix';
import { calculateRows } from '../../../utils/text';
import { AuditCardHeader } from './AuditCardHeader';
import { AuditIssueList } from './AuditIssueList';
import { WhitespaceHighlightText } from './WhitespaceHighlightText';

interface AuditRecordCardProps {
  record: SummarySheetRecord;
  issues: AuditIssue[];
  showWhitespaceMarkers: boolean;
  canUndo: boolean;
  isRunningAi: boolean;
  isBusyAiFix?: boolean;
  isCopied?: boolean;
  isFocused?: boolean;
  baselineText?: string;
  onUpdateText: (nextText: string) => void;
  onUndo: () => void;
  onRestoreOriginal: () => void;
  onApplySuggestion: (issueId: string) => void;
  onIgnoreIssue: (issueId: string) => void;
  onReopenIssue: (issueId: string) => void;
  onFixRecordMechanical: () => void;
  onRunAiSingle: () => void;
  onAiFixRecord: (mode: AuditFixMode) => void;
  onCopy: () => void;
}

export const AuditRecordCard = memo(function AuditRecordCard({
  record,
  issues,
  showWhitespaceMarkers,
  canUndo,
  isRunningAi,
  isBusyAiFix = false,
  isCopied = false,
  isFocused = false,
  baselineText,
  onUpdateText,
  onUndo,
  onRestoreOriginal,
  onApplySuggestion,
  onIgnoreIssue,
  onReopenIssue,
  onFixRecordMechanical,
  onRunAiSingle,
  onAiFixRecord,
  onCopy,
}: AuditRecordCardProps) {
  const [mode, setMode] = useState<'view' | 'edit' | 'diff'>('view');
  const [showBaseline, setShowBaseline] = useState(false);
  const [draft, setDraft] = useState(record.currentText);

  const openIssues = useMemo(() => issues.filter((i) => i.status === 'open'), [issues]);
  const ignoredIssues = useMemo(() => issues.filter((i) => i.status === 'ignored'), [issues]);
  const autoFixableCount = openIssues.filter((i) => i.autoFixable).length;

  const isEdited = record.originalText !== record.currentText;
  const byteLen = getNeisByteLength(record.currentText);
  const isOverByte = byteLen > record.byteLimit;

  const hasNeisForbidden = openIssues.some(
    (i) => i.ruleCode.startsWith('NEIS_') || i.ruleCode === 'PII_IN_BODY',
  );
  const hasDuplicate = openIssues.some((i) => i.ruleCode === 'CROSS_STUDENT_DUPLICATE');
  const hasGrammarOrEnding = openIssues.some(
    (i) =>
      i.ruleCode === 'NON_NOMINAL_ENDING' ||
      i.category === 'grammar' ||
      i.category === 'content',
  );

  const quickAiAction: { mode: AuditFixMode; label: string } | null =
    !record.isTransfer && record.currentText.trim().length > 0
      ? isOverByte
        ? { mode: 'shorten', label: 'AI 바이트 축약' }
        : hasNeisForbidden
          ? { mode: 'sanitize', label: 'AI 금지어 순화' }
          : hasDuplicate
            ? { mode: 'dedup', label: 'AI 표현 다변화' }
            : hasGrammarOrEnding
              ? { mode: 'proofread', label: 'AI 문법·어미 교정' }
              : null
      : null;

  const diffChunks = useMemo(
    () =>
      mode === 'diff' && isEdited
        ? computeCharAwareDiff(record.originalText, record.currentText)
        : [],
    [isEdited, mode, record.currentText, record.originalText],
  );

  const hasError = openIssues.some((i) => i.severity === 'error');
  const hasWarn = openIssues.some((i) => i.severity === 'warn');

  const borderTone = isFocused
    ? 'border-teal-500 ring-2 ring-teal-400/50 dark:border-teal-400'
    : hasError
      ? 'border-rose-200 dark:border-rose-900/70'
      : hasWarn
        ? 'border-amber-200 dark:border-amber-900/70'
        : isEdited
          ? 'border-emerald-200 dark:border-emerald-900/70'
          : 'border-slate-200 dark:border-slate-800';

  return (
    <article
      id={`audit-card-${record.id}`}
      className={`studio-card rounded-2xl border p-4 space-y-3 transition-all ${borderTone}`}
    >
      <AuditCardHeader
        record={record}
        openCount={openIssues.length}
        hasError={hasError}
        autoFixableCount={autoFixableCount}
        isEdited={isEdited}
        byteLen={byteLen}
        isOverByte={isOverByte}
        mode={mode}
        showBaseline={showBaseline}
        baselineText={baselineText}
        canUndo={canUndo}
        isRunningAi={isRunningAi}
        isBusyAiFix={isBusyAiFix}
        isCopied={isCopied}
        quickAiAction={quickAiAction}
        onFixRecordMechanical={onFixRecordMechanical}
        onAiFixRecord={onAiFixRecord}
        onRunAiSingle={onRunAiSingle}
        onToggleBaseline={() => setShowBaseline((v) => !v)}
        onToggleDiff={() => setMode((m) => (m === 'diff' ? 'view' : 'diff'))}
        onToggleEdit={() => {
          if (mode === 'edit') {
            onUpdateText(draft);
            setMode('view');
          } else {
            setDraft(record.currentText);
            setMode('edit');
          }
        }}
        onUndo={() => {
          onUndo();
          setMode('view');
        }}
        onRestoreOriginal={() => {
          onRestoreOriginal();
          setMode('view');
        }}
        onCopy={onCopy}
      />

      {showBaseline && baselineText && (
        <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-xs space-y-1">
          <p className="font-extrabold text-indigo-800 dark:text-indigo-200">
            1학기 기준 일람표 원문 (비교용)
          </p>
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
            {baselineText}
          </p>
        </div>
      )}

      {mode === 'edit' ? (
        <div className="space-y-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.max(3, calculateRows(draft, 55))}
            className="w-full rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 p-3 text-sm leading-relaxed"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(record.currentText);
                setMode('view');
              }}
              className="px-3 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdateText(draft);
                setMode('view');
              }}
              className="px-3.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
            >
              수정 반영
            </button>
          </div>
        </div>
      ) : mode === 'diff' && isEdited ? (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-3 text-sm leading-relaxed whitespace-pre-wrap break-words">
          {diffChunks.map((chunk, idx) => {
            const visible = showWhitespaceMarkers ? chunk.value.replace(/ /g, '·') : chunk.value;
            if (chunk.type === 'del') {
              return (
                <del
                  key={idx}
                  className="bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 px-0.5 rounded line-through"
                >
                  {visible}
                </del>
              );
            }
            if (chunk.type === 'add') {
              return (
                <ins
                  key={idx}
                  className="bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 px-0.5 rounded no-underline font-semibold"
                >
                  {visible}
                </ins>
              );
            }
            return <span key={idx}>{chunk.value}</span>;
          })}
        </div>
      ) : (
        <WhitespaceHighlightText
          text={record.currentText}
          issues={openIssues}
          showWhitespaceMarkers={showWhitespaceMarkers}
          onApplySuggestion={onApplySuggestion}
          onIgnoreIssue={onIgnoreIssue}
        />
      )}

      <AuditIssueList
        openIssues={openIssues}
        ignoredIssues={ignoredIssues}
        onApplySuggestion={onApplySuggestion}
        onIgnoreIssue={onIgnoreIssue}
        onReopenIssue={onReopenIssue}
      />
    </article>
  );
});
