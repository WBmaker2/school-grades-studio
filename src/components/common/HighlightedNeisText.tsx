import { useMemo } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { CustomNeisRule, WarningSeverity } from '../../types/neis';
import { getMergedNeisRules } from '../../utils/neis';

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

export function buildHighlightSegments(
  text: string,
  customRules: CustomNeisRule[] = [],
): HighlightSegment[] {
  const str = String(text ?? '');
  if (!str) return [];

  const rules = getMergedNeisRules(customRules);
  const spans: MatchSpan[] = [];
  for (const rule of rules) {
    const flags = rule.regex.flags.includes('g') ? rule.regex.flags : `${rule.regex.flags}g`;
    const re = new RegExp(rule.regex.source, flags);
    let m = re.exec(str);
    while (m !== null) {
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
      m = re.exec(str);
    }
  }

  if (spans.length === 0) return [{ text: str }];

  spans.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return b.end - a.end;
  });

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
  const customRules = useSettingsStore((s) => s.customRules);
  const segments = useMemo(() => buildHighlightSegments(text, customRules), [text, customRules]);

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
