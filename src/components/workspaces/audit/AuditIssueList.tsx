import { Check, EyeOff } from 'lucide-react';
import type { AuditIssue, AuditIssueCategory } from '../../../types/audit';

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

interface AuditIssueListProps {
  openIssues: AuditIssue[];
  ignoredIssues: AuditIssue[];
  onApplySuggestion: (issueId: string) => void;
  onIgnoreIssue: (issueId: string) => void;
  onReopenIssue: (issueId: string) => void;
}

export function AuditIssueList({
  openIssues,
  ignoredIssues,
  onApplySuggestion,
  onIgnoreIssue,
  onReopenIssue,
}: AuditIssueListProps) {
  return (
    <>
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
    </>
  );
}
