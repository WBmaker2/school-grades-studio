import { RotateCcw } from 'lucide-react';
import { BEHAVIOR_TAG_CATEGORIES } from '../../../data/behaviorTags';
import type { BehaviorTagState } from '../../../types/domain';

interface BehaviorTagSelectorProps {
  selectedTags: Record<string, BehaviorTagState>;
  onToggle: (tag: string) => void;
  onReset: () => void;
}

export function BehaviorTagSelector({
  selectedTags,
  onToggle,
  onReset,
}: BehaviorTagSelectorProps) {
  const selectedCount = Object.keys(selectedTags).length;

  return (
    <div className="surface-subtle p-4 sm:p-5 rounded-2xl border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            학생 특성 태그 고르기
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            한 번 선택: <span className="text-emerald-600 dark:text-emerald-400 font-bold">강점 특성(+)</span> ·
            두 번 선택: <span className="text-amber-600 dark:text-amber-400 font-bold">지도·보완 특성(△)</span> ·
            세 번 선택: 선택 해제
          </p>
        </div>
        {selectedCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="nav-utility-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>초기화 ({selectedCount})</span>
          </button>
        )}
      </div>

      <div className="space-y-3">
        {BEHAVIOR_TAG_CATEGORIES.map((cat) => (
          <div key={cat.id} className="space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
              {cat.label}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {cat.tags.map((tag) => {
                const state = selectedTags[tag];
                const toneClass =
                  state === 'positive'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : state === 'negative'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                      : 'surface-card text-slate-700 dark:text-slate-200 hover:border-emerald-300 dark:hover:border-emerald-700';

                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onToggle(tag)}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${toneClass}`}
                  >
                    {state === 'positive' ? '+ ' : state === 'negative' ? '△ ' : ''}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
