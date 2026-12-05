import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { CustomNeisRule, WarningSeverity } from '../../types/neis';
import { getMergedNeisRules } from '../../utils/neis';

interface HighlightSegment {
  text: string;
  severity?: WarningSeverity;
  category?: string;
  tip?: string;
  tooltip?: string;
}

interface MatchSpan {
  start: number;
  end: number;
  severity: WarningSeverity;
  category: string;
  tip: string;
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
          category: rule.category,
          tip: rule.tip,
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
      category: sp.category,
      tip: sp.tip,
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
  onQuickSanitize?: () => void;
}

export function HighlightedNeisText({
  text,
  className = 'neis-prose',
  onQuickSanitize,
}: HighlightedNeisTextProps) {
  const customRules = useSettingsStore((s) => s.customRules);
  const segments = useMemo(() => buildHighlightSegments(text, customRules), [text, customRules]);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeIdx === null) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setActiveIdx(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIdx(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [activeIdx]);

  const activeSeg = activeIdx !== null ? segments[activeIdx] : null;

  return (
    <div ref={wrapRef} className="space-y-1.5">
      <p className={className}>
        {segments.map((seg, idx) =>
          seg.severity ? (
            <mark
              key={idx}
              tabIndex={0}
              title={seg.tooltip}
              onClick={() => setActiveIdx((cur) => (cur === idx ? null : idx))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveIdx((cur) => (cur === idx ? null : idx));
                }
              }}
              className={seg.severity === 'error' ? 'neis-mark-error' : 'neis-mark-warn'}
            >
              {seg.text}
            </mark>
          ) : (
            <span key={idx}>{seg.text}</span>
          ),
        )}
      </p>

      {activeSeg?.severity && (
        <div
          role="dialog"
          aria-label="기재 유의 표현 상세 안내"
          className={`rounded-xl border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 animate-fadeIn ${
            activeSeg.severity === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100'
              : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" />
            <div className="space-y-0.5">
              <div className="font-extrabold">
                [{activeSeg.category}] &ldquo;{activeSeg.text}&rdquo;
              </div>
              <p className="text-[11px] opacity-90 leading-snug">{activeSeg.tip}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {onQuickSanitize && (
              <button
                type="button"
                onClick={() => {
                  setActiveIdx(null);
                  onQuickSanitize();
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles size={11} />
                <span>순화하기</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveIdx(null)}
              aria-label="안내 닫기"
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
