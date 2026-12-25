import { Fragment } from 'react';
import { PlusCircle } from 'lucide-react';
import { estimateBatchCalls } from '../../../hooks/useSessionStats';
import type { EvalItem, GradeLevel, LevelDef, LevelMode, SubjectData } from '../../../types/domain';
import { evalItemHasContent, MAX_EVAL_ITEMS, sumLevelCounts } from '../../../utils/evalLevels';
import { StickyActionBar } from '../../common/StickyActionBar';
import { TransferNumbersInput } from '../../common/TransferNumbersInput';
import { EvalItemCard } from './EvalItemCard';

interface SubjectSetupViewProps {
  gradeLevel: GradeLevel;
  subjectData: SubjectData;
  levelMode: LevelMode;
  levelNames: Record<string, string>;
  levelDef: LevelDef;
  levelDuplicated: boolean;
  randomPick: number;
  transferNumbers: string;
  isGenerating: boolean;
  isParsingFile: boolean;
  isParsingPlan: boolean;
  enrichingItemId: string | null;
  onLevelModeChange: (mode: LevelMode) => void;
  onLevelNameChange: (id: string, value: string) => void;
  onUpdateItem: (id: string, patch: Partial<EvalItem>) => void;
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  onUploadFile: (file: File, itemId: string) => void;
  onUploadPlanFile: (file: File, itemId: string, currentSubject: string) => void;
  onEnrichTopicWithAi: (itemId: string) => void;
  onRandomPickChange: (count: number) => void;
  onTransferNumbersChange: (val: string) => void;
  onGenerate: () => void;
}

export function SubjectSetupView({
  gradeLevel,
  subjectData,
  levelMode,
  levelNames,
  levelDef,
  levelDuplicated,
  randomPick,
  transferNumbers,
  isGenerating,
  isParsingFile,
  isParsingPlan,
  enrichingItemId,
  onLevelModeChange,
  onLevelNameChange,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  onUploadFile,
  onUploadPlanFile,
  onEnrichTopicWithAi,
  onRandomPickChange,
  onTransferNumbersChange,
  onGenerate,
}: SubjectSetupViewProps) {
  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          성취기준이나 평가 내용 중{' '}
          <span className="text-indigo-600 dark:text-indigo-300 font-semibold">
            한 가지만 채워도
          </span>{' '}
          수준별 맞춤 평어를 작성합니다. 평가요소 1개당{' '}
          <span className="text-indigo-600 dark:text-indigo-300 font-semibold">
            정확히 1문장씩
          </span>{' '}
          중복 없이 생성합니다. (12명 초과 시 자동 분할)
        </p>

        {/* 평가 수준(3단계 / 4단계 / 5단계) 컨트롤 */}
        <div
          className={`surface-subtle border rounded-2xl p-3.5 space-y-2 flex-shrink-0 ${
            levelMode === '5' ? 'lg:w-[372px]' : 'lg:w-84'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                성취 수준 단계
              </span>
              <span
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-100/80 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 whitespace-nowrap"
                title="설정한 단계와 표기명은 브라우저에 저장되어 새 프로젝트에도 자동 적용됩니다."
              >
                자동 저장됨
              </span>
            </div>
            <div className="inline-flex rounded-xl bg-slate-200/80 dark:bg-slate-800 p-0.5">
              {(['3', '4', '5'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onLevelModeChange(mode)}
                  aria-pressed={levelMode === mode}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    levelMode === mode
                      ? 'bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode}단계
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              수준 표기명 수정 (상위 → 하위)
            </p>
            <div className="flex items-center gap-1">
              {levelDef.ids.map((id, i) => (
                <Fragment key={id}>
                  {i > 0 && <span className="text-slate-300 dark:text-slate-600 text-xs">›</span>}
                  <input
                    type="text"
                    maxLength={6}
                    value={levelNames[id] ?? id}
                    placeholder={id}
                    onChange={(e) => onLevelNameChange(id, e.target.value)}
                    className="surface-input flex-1 min-w-0 px-1.5 py-1 text-center font-bold border rounded-lg text-xs"
                    aria-label={`${i + 1}번째 수준 이름`}
                  />
                </Fragment>
              ))}
            </div>
            {levelDuplicated && (
              <p className="text-[11px] font-bold text-rose-500 mt-1">
                수준 이름이 서로 중복되지 않게 입력해주세요.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {subjectData.items.map((item, i) => (
          <EvalItemCard
            key={item.id}
            item={item}
            index={i}
            total={subjectData.items.length}
            gradeLevel={gradeLevel}
            levelDef={levelDef}
            isParsing={isParsingFile}
            isParsingPlan={isParsingPlan}
            isEnrichingTopic={enrichingItemId === item.id}
            onChange={(patch) => onUpdateItem(item.id, patch)}
            onRemove={() => onRemoveItem(item.id)}
            onUploadFile={(file) => onUploadFile(file, item.id)}
            onUploadPlanFile={(file, subj) => onUploadPlanFile(file, item.id, subj)}
            onEnrichTopicWithAi={() => onEnrichTopicWithAi(item.id)}
          />
        ))}

        {subjectData.items.length < MAX_EVAL_ITEMS && (
          <button
            type="button"
            onClick={onAddItem}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs sm:text-sm hover:bg-indigo-50/60 dark:hover:bg-indigo-950/40 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <PlusCircle size={17} />
            <span>
              평가요소 추가하기 ({subjectData.items.length}/{MAX_EVAL_ITEMS})
            </span>
          </button>
        )}
      </div>

      {subjectData.items.length >= 3 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/40">
          <label
            htmlFor="random-item-count"
            className="text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200 whitespace-nowrap"
          >
            학생별 평가요소 무작위 배합
          </label>
          <select
            id="random-item-count"
            value={randomPick}
            onChange={(e) => onRandomPickChange(parseInt(e.target.value, 10))}
            className="surface-input w-full sm:w-48 px-3 py-2 text-xs sm:text-sm font-semibold border rounded-xl cursor-pointer"
          >
            <option value={0}>전체 ({subjectData.items.length}개 모두 반영)</option>
            {Array.from({ length: subjectData.items.length - 1 }, (_, i) => i + 1).map((k) => (
              <option key={k} value={k}>
                임의 {k}개씩 조합
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            지정한 개수만큼 학생마다 평가요소를 고르게 뽑아 문장을 구성합니다.
          </p>
        </div>
      )}

      <TransferNumbersInput value={transferNumbers} onChange={onTransferNumbersChange} />

      {(() => {
        const activeCounts = subjectData.items
          .map((it, idx) => ({
            index: idx + 1,
            hasContent: evalItemHasContent(it),
            total: sumLevelCounts(it.counts, levelDef),
          }))
          .filter((x) => x.hasContent);
        const uniqueTotals = new Set(activeCounts.map((x) => x.total));
        if (activeCounts.length < 2 || uniqueTotals.size <= 1) return null;
        return (
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200 leading-relaxed">
            평가요소별 배정 인원수가 서로 다릅니다 (
            {activeCounts.map((x) => `평가요소 ${x.index}: ${x.total}명`).join(' · ')}). 결시
            학생이 아니라면 모든 평가요소의 총 인원수가 학급 인원과 일치하는지 확인해주세요.
          </div>
        );
      })()}

      <StickyActionBar
        tone="indigo"
        summaryText={`평가요소 ${subjectData.items.filter(evalItemHasContent).length}/${subjectData.items.length}개 · 총 ${subjectData.items.reduce((s, it) => s + sumLevelCounts(it.counts, levelDef), 0)}명`}
        estimatedCalls={subjectData.items
          .filter(evalItemHasContent)
          .reduce((calls, it) => calls + estimateBatchCalls(sumLevelCounts(it.counts, levelDef)), 0)}
        buttonLabel="교과평가 평어 생성하기"
        disabled={!subjectData.items.some(evalItemHasContent)}
        isLoading={isGenerating}
        onAction={onGenerate}
      />
    </div>
  );
}
