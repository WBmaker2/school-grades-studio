import { Loader2, Sparkles } from 'lucide-react';
import type { BehaviorData } from '../../../types/domain';
import { BehaviorTagSelector } from './BehaviorTagSelector';

interface BehaviorSetupViewProps {
  behaviorData: BehaviorData;
  isGenerating: boolean;
  onChange: (next: BehaviorData) => void;
  onToggleTag: (tag: string) => void;
  onResetTags: () => void;
  onGenerate: () => void;
}

const DIMENSIONS: Array<{ key: 'personality' | 'learning' | 'social'; label: string }> = [
  { key: 'personality', label: '인성' },
  { key: 'learning', label: '학습 태도' },
  { key: 'social', label: '교우관계' },
];

export function BehaviorSetupView({
  behaviorData,
  isGenerating,
  onChange,
  onToggleTag,
  onResetTags,
  onGenerate,
}: BehaviorSetupViewProps) {
  return (
    <div className="space-y-5">
      <BehaviorTagSelector
        selectedTags={behaviorData.selectedTags}
        onToggle={onToggleTag}
        onReset={onResetTags}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {DIMENSIONS.map((dim) => (
          <div key={dim.key} className="surface-subtle p-4 rounded-2xl border space-y-2">
            <label
              htmlFor={`beh-${dim.key}`}
              className="block text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              {dim.label}
            </label>
            <select
              id={`beh-${dim.key}`}
              value={behaviorData[dim.key]}
              onChange={(e) => onChange({ ...behaviorData, [dim.key]: e.target.value })}
              className="surface-input w-full p-2.5 border rounded-xl text-sm font-semibold cursor-pointer"
            >
              <option>매우우수</option>
              <option>우수</option>
              <option>보통</option>
              <option>노력요함</option>
              <option>지도필요</option>
            </select>
          </div>
        ))}
      </div>

      <div className="surface-subtle p-5 rounded-2xl border space-y-2">
        <div className="flex justify-between items-center">
          <label htmlFor="beh-count" className="text-sm font-bold text-slate-800 dark:text-slate-100">
            작성할 문장 수
          </label>
          <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-200 bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 rounded-lg">
            {behaviorData.count}문장
          </span>
        </div>
        <input
          id="beh-count"
          type="range"
          min={3}
          max={25}
          value={behaviorData.count}
          onChange={(e) => onChange({ ...behaviorData, count: parseInt(e.target.value, 10) })}
          className="w-full h-1.5 rounded-lg accent-emerald-600 cursor-pointer"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="beh-custom" className="block text-sm font-bold text-slate-800 dark:text-slate-100">
          교사 관찰 메모 <span className="text-xs font-normal text-slate-400">(선택)</span>
        </label>
        <textarea
          id="beh-custom"
          className="surface-input w-full h-28 p-4 border rounded-2xl resize-none text-sm leading-relaxed"
          placeholder="예: 친구가 어려워할 때 먼저 다가가서 도와줌 / 발표 시 목소리가 작지만 차분하게 끝까지 설명함"
          value={behaviorData.customText}
          onChange={(e) => onChange({ ...behaviorData, customText: e.target.value })}
        />
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg shadow-emerald-500/25 flex items-center gap-2 disabled:opacity-50 cursor-pointer text-sm"
        >
          {isGenerating ? <Loader2 className="animate-spin" size={19} /> : <Sparkles size={18} />}
          <span>행동발달 평어 만들기</span>
        </button>
      </div>
    </div>
  );
}
