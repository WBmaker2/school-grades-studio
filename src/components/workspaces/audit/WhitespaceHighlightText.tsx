import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, EyeOff, X } from 'lucide-react';
import type { AuditIssue } from '../../../types/audit';

interface RenderSegment {
  text: string;
  issue?: AuditIssue;
}

const SEVERITY_PRIORITY: Record<AuditIssue['severity'], number> = {
  error: 0,
  warn: 1,
  info: 2,
};

function buildAuditSegments(text: string, issues: AuditIssue[]): RenderSegment[] {
  if (!text) return [];
  const ranged = issues
    .filter(
      (i) =>
        i.status === 'open' &&
        i.start !== undefined &&
        i.end !== undefined &&
        i.start >= 0 &&
        i.end > i.start &&
        i.end <= text.length,
    )
    .sort((a, b) => {
      if ((a.start ?? 0) !== (b.start ?? 0)) return (a.start ?? 0) - (b.start ?? 0);
      if (SEVERITY_PRIORITY[a.severity] !== SEVERITY_PRIORITY[b.severity]) {
        return SEVERITY_PRIORITY[a.severity] - SEVERITY_PRIORITY[b.severity];
      }
      return (b.end ?? 0) - (a.end ?? 0);
    });

  if (ranged.length === 0) return [{ text }];

  const merged: AuditIssue[] = [];
  let lastEnd = 0;
  for (const iss of ranged) {
    const start = iss.start ?? 0;
    const end = iss.end ?? 0;
    if (start < lastEnd) continue;
    merged.push(iss);
    lastEnd = end;
  }

  const segments: RenderSegment[] = [];
  let cursor = 0;
  for (const iss of merged) {
    const start = iss.start ?? 0;
    const end = iss.end ?? 0;
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start) });
    }
    segments.push({ text: text.slice(start, end), issue: iss });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

function renderVisibleSpaceText(raw: string, issue: AuditIssue, showMarkers: boolean): string {
  if (!showMarkers) return raw;
  if (issue.ruleCode === 'DOUBLE_SPACE') {
    return '·'.repeat(raw.length);
  }
  if (issue.ruleCode === 'SPECIAL_SPACE') {
    return '␣'.repeat(raw.length);
  }
  if (issue.ruleCode === 'EDGE_SPACE') {
    return '·'.repeat(raw.length);
  }
  if (issue.ruleCode === 'SPACE_BEFORE_PUNCT') {
    return raw.replace(/ /g, '·');
  }
  if (issue.ruleCode === 'BRACKET_INNER_SPACE') {
    return raw.replace(/ /g, '·');
  }
  if (issue.ruleCode === 'UNEXPECTED_LINEBREAK') {
    return '↵';
  }
  if (issue.ruleCode === 'INVISIBLE_CHAR') {
    return '[ZWSP]';
  }
  return raw;
}

interface WhitespaceHighlightTextProps {
  text: string;
  issues: AuditIssue[];
  showWhitespaceMarkers: boolean;
  onApplySuggestion: (issueId: string) => void;
  onIgnoreIssue: (issueId: string) => void;
}

export function WhitespaceHighlightText({
  text,
  issues,
  showWhitespaceMarkers,
  onApplySuggestion,
  onIgnoreIssue,
}: WhitespaceHighlightTextProps) {
  const segments = useMemo(() => buildAuditSegments(text, issues), [text, issues]);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeIssueId) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setActiveIssueId(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIssueId(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [activeIssueId]);

  const activeIssue = useMemo(
    () => (activeIssueId ? issues.find((i) => i.id === activeIssueId && i.status === 'open') ?? null : null),
    [activeIssueId, issues],
  );

  if (!text.trim()) {
    return (
      <p className="text-xs italic text-slate-400 dark:text-slate-500 py-1">
        (기재된 내용이 없습니다)
      </p>
    );
  }

  return (
    <div ref={wrapRef} className="space-y-2">
      <p className="neis-prose whitespace-pre-wrap break-words leading-relaxed">
        {segments.map((seg, idx) => {
          if (!seg.issue) {
            return <span key={idx}>{seg.text}</span>;
          }
          const iss = seg.issue;
          const isSpaceVisual =
            showWhitespaceMarkers &&
            (iss.ruleCode === 'DOUBLE_SPACE' ||
              iss.ruleCode === 'SPECIAL_SPACE' ||
              iss.ruleCode === 'EDGE_SPACE' ||
              iss.ruleCode === 'UNEXPECTED_LINEBREAK' ||
              iss.ruleCode === 'INVISIBLE_CHAR');
          const markClass = isSpaceVisual
            ? 'audit-space-mark'
            : iss.severity === 'error'
              ? 'neis-mark-error'
              : iss.severity === 'warn'
                ? 'neis-mark-warn'
                : 'audit-issue-info';
          const display = renderVisibleSpaceText(seg.text, iss, showWhitespaceMarkers);
          return (
            <mark
              key={idx}
              tabIndex={0}
              title={`[${iss.title}] ${iss.message}`}
              onClick={() => setActiveIssueId((cur) => (cur === iss.id ? null : iss.id))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveIssueId((cur) => (cur === iss.id ? null : iss.id));
                }
              }}
              className={markClass}
            >
              {display}
            </mark>
          );
        })}
      </p>

      {activeIssue && (
        <div
          role="dialog"
          aria-label="오류 상세 안내"
          className={`rounded-xl border px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 animate-fadeIn ${
            activeIssue.severity === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
              : activeIssue.severity === 'warn'
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                : 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-100'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold flex flex-wrap items-center gap-1.5">
                <span>{activeIssue.title}</span>
                {activeIssue.source === 'ai' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
                    AI 심층
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-90 leading-snug">{activeIssue.message}</p>
              {activeIssue.suggestion !== undefined && (
                <p className="text-[11px] font-semibold">
                  수정 제안:{' '}
                  <code className="px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/60">
                    {activeIssue.suggestion === '' ? '(삭제)' : activeIssue.suggestion === ' ' ? '(1칸 공백)' : activeIssue.suggestion}
                  </code>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {activeIssue.suggestion !== undefined && (
              <button
                type="button"
                onClick={() => {
                  onApplySuggestion(activeIssue.id);
                  setActiveIssueId(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check size={12} />
                <span>제안 반영</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onIgnoreIssue(activeIssue.id);
                setActiveIssueId(null);
              }}
              className="px-2 py-1 rounded-lg border border-current/25 hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <EyeOff size={11} />
              <span>무시</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveIssueId(null)}
              aria-label="상세 안내 닫기"
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
