import { useState } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import { LENGTH_PRESETS, TONE_PRESETS } from '../../data/stylePresets';
import type { WritingStyleConfig } from '../../types/domain';

interface StylePresetBarProps {
  style: WritingStyleConfig;
  onChange: (next: WritingStyleConfig) => void;
}

export function StylePresetBar({ style, onChange }: StylePresetBarProps) {
  const [expanded, setExpanded] = useState(false);
  const activeTone = TONE_PRESETS.find((t) => t.id === style.tone) || TONE_PRESETS[0];
  const activeLength = LENGTH_PRESETS.find((l) => l.id === style.length) || LENGTH_PRESETS[1];
  const hasExample = Boolean(style.exampleText.trim());

  return (
    <div className="surface-subtle rounded-2xl border p-3 sm:p-3.5 space-y-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <SlidersHorizontal size={14} className="text-indigo-500 flex-shrink-0" />
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
            교사 문체 · 분량 프리셋
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
            {activeTone.label}
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {activeLength.label}
          </span>
          {hasExample && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">
              내 예시 문체 적용중
            </span>
          )}
        </div>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
          <span>{expanded ? '접기' : '문체·예시 설정'}</span>
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {expanded && (
        <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80 space-y-3 animate-fadeIn">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">문체 스타일</span>
              <div className="grid grid-cols-2 gap-1.5">
                {TONE_PRESETS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChange({ ...style, tone: t.id })}
                    title={t.hint}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border text-left transition-colors cursor-pointer ${
                      style.tone === t.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'surface-card hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">권장 분량</span>
              <div className="grid grid-cols-3 gap-1.5">
                {LENGTH_PRESETS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onChange({ ...style, length: l.id })}
                    className={`px-2 py-1.5 rounded-xl text-xs font-bold border text-center transition-colors cursor-pointer ${
                      style.length === l.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'surface-card hover:border-indigo-300 dark:hover:border-indigo-700'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="style-fewshot-input"
              className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
            >
              나만의 예시 문장 참고 (Few-shot · 선택)
            </label>
            <textarea
              id="style-fewshot-input"
              rows={2}
              value={style.exampleText}
              onChange={(e) => onChange({ ...style, exampleText: e.target.value })}
              placeholder="평소 선생님이 자주 쓰시는 생기부 문장 1~2개를 붙여넣으면 비슷한 어조와 호흡으로 생성합니다."
              className="surface-input w-full p-2.5 border rounded-xl text-xs leading-relaxed resize-y"
            />
          </div>
        </div>
      )}
    </div>
  );
}
