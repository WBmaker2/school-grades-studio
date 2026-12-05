import { useMemo } from 'react';
import { NEIS_WARNING_RULES } from '../../data/neisRules';
import type { WarningSeverity } from '../../types/neis';

interface HighlightSegment {
  text: string;
  severity?: WarningSeverity;
  tooltip?: string;
}

interface MatchSpan {
  start: number;
  end: number;
  severity: WarningSeverity;
  tooltip: string;
}

export function buildHighlightSegments(text: string): HighlightSegment[] {
  const str = String(text ?? '');
  if (!str) return [];

  const spans: MatchSpan[] = [];
  for (const rule of NEIS_WARNING_RULES) {
    const flags = rule.regex.flags.includes('g') ? rule.regex.flags : `${rule.regex.flags}g`;
    const re = new RegExp(rule.regex.source, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(str)) !== null) {
      if (!m[0]) break;
      const leadingSpace = m[0].length - m[0].trimStart().length;
      const start = m.index + leadingSpace;
      const end = m.index + m[0].length;
      if (end > start) {
        spans.push({
          start,
          end,
          severity: rule.level,
          tooltip: `[${rule.category}] ${rule.tip}`,
        });
      }
    }
  }

  if (spans.length === 0) return [{ text: str }];

  // 시작 위치 오름차순, error 우선
  spans.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return b.end - a.end;
  });

  // 겹치는 구간 제거(우선순위 높은 구간 유지)
  const merged: MatchSpan[] = [];
  let lastEnd = 0;
  for (const sp of spans) {
    if (sp.start < lastEnd) continue;
    merged.push(sp);
    lastEnd = sp.end;
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const sp of merged) {
    if (sp.start > cursor) {
      segments.push({ text: str.slice(cursor, sp.start) });
    }
    segments.push({
      text: str.slice(sp.start, sp.end),
      severity: sp.severity,
      tooltip: sp.tooltip,
    });
    cursor = sp.end;
  }
  if (cursor < str.length) {
    segments.push({ text: str.slice(cursor) });
  }

  return segments;
}

interface HighlightedNeisTextProps {
  text: string;
  className?: string;
}

export function HighlightedNeisText({
  text,
  className = 'text-sm text-slate-800 dark:text-slate-100 leading-relaxed',
}: HighlightedNeisTextProps) {
  const segments = useMemo(() => buildHighlightSegments(text), [text]);

  return (
    <p className={className}>
      {segments.map((seg, idx) =>
        seg.severity ? (
          <mark
            key={idx}
            title={seg.tooltip}
            className={seg.severity === 'error' ? 'neis-mark-error' : 'neis-mark-warn'}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </p>
  );
}
