import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  EyeOff,
  GitCompare,
  Loader2,
  RotateCcw,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { AuditIssue, AuditIssueCategory, SummarySheetRecord } from '../../../types/audit';
import type { AuditFixMode } from '../../../types/neis';
import { getNeisByteLength } from '../../../utils/neis';
import { computeCharAwareDiff } from '../../../utils/summaryAutoFix';
import { calculateRows } from '../../../utils/text';
import { WhitespaceHighlightText } from './WhitespaceHighlightText';

const CATEGORY_BADGE: Record<AuditIssueCategory, { label: string; cls: string }> = {
  spacing: {
    label: '띄어쓰기',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200',
  },
  format: {
    label: '서식·부호',
    cls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-200',
  },
  neis: {
    label: 'NEIS 규칙',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200',
  },
  grammar: {
    label: '문법·맞춤법',
    cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200',
  },
  content: {
    label: '내용 오류',
    cls: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/70 dark:text-fuchsia-200',
  },
  consistency: {
    label: '중복·누락',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
  },
};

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

export function AuditRecordCard({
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

  // 상황에 맞는 최우선 원클릭 AI 교정 액션 1개 추천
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
    () => (mode === 'diff' && isEdited ? computeCharAwareDiff(record.originalText, record.currentText) : []),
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
      {/* 카드 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-700/70">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-black tabular-nums">
            {record.studentNo}번
          </span>
          <span className="px-2.5 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 text-xs font-extrabold">
            {record.areaLabel}
          </span>
          {record.achievementLevel && (
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold">
              성취도: {record.achievementLevel}
            </span>
          )}
          {record.isTransfer && (
            <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
              전출/학적변동
            </span>
          )}
          {openIssues.length === 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 size={13} />
              <span>{isEdited ? '수정 완료' : '정상'}</span>
            </span>
          ) : (
            <span
              className={`text-[11px] font-extrabold tabular-nums ${
                hasError ? 'text-rose-600 dark:text-rose-300' : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              점검 필요 {openIssues.length}건
            </span>
          )}
          {record.aiAudited && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
              AI 검수됨
            </span>
          )}
          <span
            className={`text-[11px] tabular-nums font-semibold ${
              isOverByte ? 'text-rose-600 font-extrabold' : 'text-slate-400'
            }`}
          >
            {byteLen} / {record.byteLimit}B
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {autoFixableCount > 0 && (
            <button
              type="button"
              onClick={onFixRecordMechanical}
              className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Wand2 size={12} />
              <span>공백 자동수정</span>
            </button>
          )}

          {quickAiAction && (
            <button
              type="button"
              disabled={isRunningAi || isBusyAiFix}
              onClick={() => onAiFixRecord(quickAiAction.mode)}
              className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-45 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              title="이 항목의 핵심 오류를 AI로 즉시 교정합니다"
            >
              {isBusyAiFix ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              <span>{isBusyAiFix ? '교정 중...' : quickAiAction.label}</span>
            </button>
          )}

          {!record.isTransfer && record.currentText.trim().length > 0 && (
            <button
              type="button"
              disabled={isRunningAi || isBusyAiFix}
              onClick={onRunAiSingle}
              className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-200 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              title="이 항목만 AI 내용·문법 심층 검수"
            >
              <Sparkles size={12} />
              <span>AI 검수</span>
            </button>
          )}

          {baselineText && (
            <button
              type="button"
              onClick={() => setShowBaseline((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 cursor-pointer ${
                showBaseline
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
              }`}
            >
              <span>1학기 원문</span>
            </button>
          )}

          {isEdited && (
            <button
              type="button"
              onClick={() => setMode((m) => (m === 'diff' ? 'view' : 'diff'))}
              className={`px-2.5 py-1 rounded-lg border font-bold inline-flex items-center gap-1 cursor-pointer ${
                mode === 'diff'
                  ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <GitCompare size={12} />
              <span>비교</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (mode === 'edit') {
                onUpdateText(draft);
                setMode('view');
              } else {
                setDraft(record.currentText);
                setMode('edit');
              }
            }}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            {mode === 'edit' ? <Check size={12} /> : <Edit3 size={12} />}
            <span>{mode === 'edit' ? '저장' : '편집'}</span>
          </button>

          {canUndo && (
            <button
              type="button"
              onClick={() => {
                onUndo();
                setMode('view');
              }}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="직전 수정 되돌리기"
              aria-label="직전 수정 되돌리기"
            >
              <Undo2 size={12} />
            </button>
          )}

          {isEdited && (
            <button
              type="button"
              onClick={() => {
                onRestoreOriginal();
                setMode('view');
              }}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="업로드 원문으로 복원"
              aria-label="업로드 원문으로 복원"
            >
              <RotateCcw size={12} />
            </button>
          )}

          <button
            type="button"
            onClick={onCopy}
            className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer ${
              isCopied
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900'
            }`}
          >
            {isCopied ? <Check size={12} /> : <Copy size={12} />}
            <span>{isCopied ? '복사됨' : '복사'}</span>
          </button>
        </div>
      </div>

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

      {/* 본문 뷰어 / 편집기 / Diff */}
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

      {/* 발견된 오류 목록 */}
      {openIssues.length > 0 && (
        <ul className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
          {openIssues.map((iss) => {
            const badge = CATEGORY_BADGE[iss.category];
            return (
              <li
                key={iss.id}
                className="rounded-xl bg-slate-50/90 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 px-3 py-2 flex flex-wrap items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                        iss.severity === 'error'
                          ? 'bg-rose-600 text-white'
                          : iss.severity === 'warn'
                            ? 'bg-amber-500 text-white'
                            : 'bg-sky-600 text-white'
                      }`}
                    >
                      {iss.severity === 'error' ? '필수' : iss.severity === 'warn' ? '권장' : '참고'}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {iss.source === 'ai' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200">
                        AI
                      </span>
                    )}
                    <span className="font-extrabold text-slate-800 dark:text-slate-100">
                      {iss.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {iss.message}
                  </p>
                  {iss.suggestion !== undefined && (
                    <p className="text-[11px] text-teal-800 dark:text-teal-300 font-semibold">
                      수정 제안:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60">
                        {iss.suggestion === ''
                          ? '(삭제)'
                          : iss.suggestion === ' '
                            ? '(1칸 공백)'
                            : iss.suggestion}
                      </code>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {iss.suggestion !== undefined && (
                    <button
                      type="button"
                      onClick={() => onApplySuggestion(iss.id)}
                      className="px-2 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check size={11} />
                      <span>반영</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onIgnoreIssue(iss.id)}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    title="이 경고를 확인 완료(무시) 처리합니다"
                  >
                    <EyeOff size={11} />
                    <span>무시</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {ignoredIssues.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-400">
          <span>무시됨 {ignoredIssues.length}건:</span>
          {ignoredIssues.map((iss) => (
            <button
              key={iss.id}
              type="button"
              onClick={() => onReopenIssue(iss.id)}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              title="클릭하여 경고 다시 표시"
            >
              {iss.title} ↺
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
