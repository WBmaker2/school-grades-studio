import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  GitCompare,
  Loader2,
  RotateCcw,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { SummarySheetRecord } from '../../../types/audit';
import type { AuditFixMode } from '../../../types/neis';

interface AuditCardHeaderProps {
  record: SummarySheetRecord;
  openCount: number;
  hasError: boolean;
  autoFixableCount: number;
  isEdited: boolean;
  byteLen: number;
  isOverByte: boolean;
  mode: 'view' | 'edit' | 'diff';
  showBaseline: boolean;
  baselineText?: string;
  canUndo: boolean;
  isRunningAi: boolean;
  isBusyAiFix: boolean;
  isCopied: boolean;
  quickAiAction: { mode: AuditFixMode; label: string } | null;
  onFixRecordMechanical: () => void;
  onAiFixRecord: (mode: AuditFixMode) => void;
  onRunAiSingle: () => void;
  onToggleBaseline: () => void;
  onToggleDiff: () => void;
  onToggleEdit: () => void;
  onUndo: () => void;
  onRestoreOriginal: () => void;
  onCopy: () => void;
}

export function AuditCardHeader({
  record,
  openCount,
  hasError,
  autoFixableCount,
  isEdited,
  byteLen,
  isOverByte,
  mode,
  showBaseline,
  baselineText,
  canUndo,
  isRunningAi,
  isBusyAiFix,
  isCopied,
  quickAiAction,
  onFixRecordMechanical,
  onAiFixRecord,
  onRunAiSingle,
  onToggleBaseline,
  onToggleDiff,
  onToggleEdit,
  onUndo,
  onRestoreOriginal,
  onCopy,
}: AuditCardHeaderProps) {
  return (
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
        {openCount === 0 ? (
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
            점검 필요 {openCount}건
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
            onClick={onToggleBaseline}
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
            onClick={onToggleDiff}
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
          onClick={onToggleEdit}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          {mode === 'edit' ? <Check size={12} /> : <Edit3 size={12} />}
          <span>{mode === 'edit' ? '저장' : '편집'}</span>
        </button>

        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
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
            onClick={onRestoreOriginal}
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
          className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
            isCopied
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white border border-transparent dark:border-slate-600'
          }`}
        >
          {isCopied ? <Check size={12} /> : <Copy size={12} />}
          <span>{isCopied ? '복사됨' : '복사'}</span>
        </button>
      </div>
    </div>
  );
}
