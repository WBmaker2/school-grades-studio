import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, Sparkles } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { CoachIssue } from '../../types/neis';
import { analyzeSentenceQuality } from '../../utils/qualityCoach';

interface QualityCoachBadgeProps {
  text: string;
  isBusy?: boolean;
  onUpgradeWithCoach?: (issues: CoachIssue[]) => void;
}

export function QualityCoachBadge({
  text,
  isBusy = false,
  onUpgradeWithCoach,
}: QualityCoachBadgeProps) {
  const coachEnabled = useSettingsStore((s) => s.coachEnabled);
  const customRules = useSettingsStore((s) => s.customRules);
  const [open, setOpen] = useState(false);

  const report = useMemo(() => analyzeSentenceQuality(text, customRules), [text, customRules]);

  if (!coachEnabled || !text.trim()) return null;

  const badgeTone =
    report.score >= 85
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
      : report.score >= 70
        ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800'
        : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800';

  return (
    <div className="inline-flex flex-col items-start">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border text-[11px] tabular-nums cursor-pointer transition-colors ${badgeTone}`}
        title="로컬 AI 생기부 품질 코칭 피드백 보기 (API 호출 없음)"
      >
        <span>품질 {report.score}점</span>
        {report.issues.length > 0 && <span>· 보완 {report.issues.length}</span>}
        {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
      </button>

      {open && (
        <div className="mt-2 w-full max-w-md surface-subtle border rounded-xl p-3 space-y-2 text-xs shadow-sm animate-fadeIn">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
              생기부 품질 코칭 · {report.score}점 ({report.grade})
            </span>
            {onUpgradeWithCoach && report.issues.length > 0 && (
              <button
                type="button"
                onClick={() => onUpgradeWithCoach(report.issues)}
                disabled={isBusy}
                className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                <span>AI로 구체화</span>
              </button>
            )}
          </div>

          {report.strengths.length > 0 && (
            <ul className="space-y-1 text-[11px] text-emerald-700 dark:text-emerald-300">
              {report.strengths.map((st) => (
                <li key={st} className="flex items-start gap-1.5">
                  <CheckCircle2 size={12} className="mt-0.5 flex-shrink-0" />
                  <span>{st}</span>
                </li>
              ))}
            </ul>
          )}

          {report.issues.length > 0 ? (
            <ul className="space-y-1.5 text-[11px] text-slate-700 dark:text-slate-200">
              {report.issues.map((issue) => (
                <li
                  key={issue.id}
                  className="surface-card border rounded-lg px-2.5 py-1.5 space-y-0.5"
                >
                  <div className="font-bold text-indigo-700 dark:text-indigo-300">
                    {issue.category}
                    {issue.matched?.length ? ` (${issue.matched.join(', ')})` : ''}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-snug">{issue.message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
              구체적 행동 근거와 문장 호흡이 균형 잡힌 우수한 문장입니다.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
