import { Sparkles } from 'lucide-react';
import { AUTONOMOUS_ACTIVITY_EVENTS } from '../../../data/behaviorTags';
import { estimateBatchCalls } from '../../../hooks/useSessionStats';
import type { CreativeCategory, CreativeData } from '../../../types/domain';
import { StickyActionBar } from '../../common/StickyActionBar';
import { TransferNumbersInput } from '../../common/TransferNumbersInput';

interface CreativeSetupViewProps {
  creativeData: CreativeData;
  transferNumbers: string;
  isGenerating: boolean;
  onChange: (next: CreativeData) => void;
  onTransferNumbersChange: (val: string) => void;
  onOpenOfficerModal: () => void;
  onGenerate: () => void;
}

const CATEGORIES: CreativeCategory[] = ['자율활동', '동아리활동', '봉사활동', '진로활동'];

export function CreativeSetupView({
  creativeData,
  transferNumbers,
  isGenerating,
  onChange,
  onTransferNumbersChange,
  onOpenOfficerModal,
  onGenerate,
}: CreativeSetupViewProps) {
  const isAutonomous = creativeData.category === '자율활동';
  const disableGenerate =
    isGenerating ||
    (isAutonomous &&
      creativeData.creativeMode === 'option1' &&
      creativeData.selectedEvents.length !== creativeData.sentencesPerStudent);

  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onChange({ ...creativeData, category: cat })}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              creativeData.category === cat
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {cat}
          </button>
        ))}
        <button
          type="button"
          onClick={onOpenOfficerModal}
          className="sm:ml-auto px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer bg-violet-600 text-white hover:bg-violet-700 shadow-sm flex items-center gap-1.5"
        >
          <Sparkles size={14} />
          <span>학급 임원 평어 생성</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-subtle p-4 rounded-2xl border space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="cre-students" className="text-sm font-bold text-slate-800 dark:text-slate-100">
              대상 인원 수
            </label>
            <span className="text-xs font-extrabold text-rose-700 dark:text-rose-200 bg-rose-100 dark:bg-rose-950/70 px-2.5 py-0.5 rounded-lg">
              {creativeData.studentCount}명
            </span>
          </div>
          <input
            id="cre-students"
            type="range"
            min={1}
            max={50}
            value={creativeData.studentCount}
            onChange={(e) =>
              onChange({ ...creativeData, studentCount: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 rounded-lg accent-rose-600 cursor-pointer"
          />
        </div>

        <div className="surface-subtle p-4 rounded-2xl border space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="cre-sentences" className="text-sm font-bold text-slate-800 dark:text-slate-100">
              1인당 작성 문장 수
            </label>
            <span className="text-xs font-extrabold text-rose-700 dark:text-rose-200 bg-rose-100 dark:bg-rose-950/70 px-2.5 py-0.5 rounded-lg">
              {creativeData.sentencesPerStudent}문장
            </span>
          </div>
          <input
            id="cre-sentences"
            type="range"
            min={1}
            max={10}
            value={creativeData.sentencesPerStudent}
            onChange={(e) =>
              onChange({ ...creativeData, sentencesPerStudent: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 rounded-lg accent-rose-600 cursor-pointer"
          />
        </div>
      </div>

      {isAutonomous && (
        <div className="space-y-2.5 bg-rose-50/50 dark:bg-rose-950/30 p-4 rounded-2xl border border-rose-200/70 dark:border-rose-900/70">
          <p className="text-xs font-bold text-rose-800 dark:text-rose-200">학생별 활동 조합 방식</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                creativeData.creativeMode === 'option1'
                  ? 'surface-card border-rose-400 dark:border-rose-600 shadow-xs'
                  : 'surface-subtle'
              }`}
            >
              <input
                type="radio"
                name="creativeMode"
                value="option1"
                checked={creativeData.creativeMode === 'option1'}
                onChange={() => onChange({ ...creativeData, creativeMode: 'option1' })}
                className="mt-0.5 accent-rose-600 cursor-pointer"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-white block">동일 활동 적용</strong>
                1인당 문장 수({creativeData.sentencesPerStudent}개)에 맞춰 고른 활동을 모든 학생에게 고르게 반영
              </span>
            </label>
            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                creativeData.creativeMode === 'option2'
                  ? 'surface-card border-rose-400 dark:border-rose-600 shadow-xs'
                  : 'surface-subtle'
              }`}
            >
              <input
                type="radio"
                name="creativeMode"
                value="option2"
                checked={creativeData.creativeMode === 'option2'}
                onChange={() => onChange({ ...creativeData, creativeMode: 'option2' })}
                className="mt-0.5 accent-rose-600 cursor-pointer"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-white block">다양한 활동 배합</strong>
                여러 활동을 넉넉히 선택하면 학생마다 겹치지 않게 골라 구성
              </span>
            </label>
          </div>
        </div>
      )}

      {isAutonomous ? (
        <>
          <div className="surface-subtle p-4 sm:p-5 rounded-2xl border space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                범교과·자율활동 항목 고르기
              </h3>
              {creativeData.creativeMode === 'option1' && (
                <span className="text-xs bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                  {creativeData.selectedEvents.length} / {creativeData.sentencesPerStudent} 선택
                </span>
              )}
            </div>
            {creativeData.creativeMode === 'option1' &&
              creativeData.selectedEvents.length >= creativeData.sentencesPerStudent && (
                <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200/70 dark:border-rose-800/60 rounded-xl px-3 py-2">
                  ‘동일 활동 적용’에서는 1인당 작성 문장 수({creativeData.sentencesPerStudent}개)만큼만 선택할 수 있습니다. 다른 항목을 고르려면 기존 선택을 해제하거나 ‘다양한 활동 배합’을 선택하세요.
                </p>
              )}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {AUTONOMOUS_ACTIVITY_EVENTS.map((evt) => {
                const isChecked = creativeData.selectedEvents.includes(evt);
                const canCheck =
                  creativeData.creativeMode === 'option2' ||
                  isChecked ||
                  creativeData.selectedEvents.length < creativeData.sentencesPerStudent;

                return (
                  <label
                    key={evt}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors select-none ${
                      isChecked
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 font-semibold'
                        : 'surface-card hover:border-rose-200 dark:hover:border-rose-800'
                    } ${!canCheck ? 'opacity-45 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!canCheck}
                      onChange={(e) => {
                        if (!canCheck && !isChecked) return;
                        const nextEvents = e.target.checked
                          ? [...creativeData.selectedEvents, evt]
                          : creativeData.selectedEvents.filter((x) => x !== evt);
                        onChange({ ...creativeData, selectedEvents: nextEvents });
                      }}
                      className="rounded accent-rose-600 cursor-pointer"
                    />
                    <span className="truncate">{evt}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="cre-memo" className="block font-bold text-slate-800 dark:text-slate-100 text-sm">
              현장 활동 참고 메모 <span className="text-xs font-normal text-slate-400">(선택)</span>
            </label>
            <textarea
              id="cre-memo"
              className="surface-input w-full h-24 p-4 border rounded-2xl resize-none text-sm"
              placeholder="예: 학급 회의에서 안건을 주도적으로 발의하고 의견을 정리함"
              value={creativeData.customInput}
              onChange={(e) => onChange({ ...creativeData, customInput: e.target.value })}
            />
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <label htmlFor="cre-detail" className="block font-bold text-slate-800 dark:text-slate-100 text-sm">
            {creativeData.category} 주요 활동 내용
          </label>
          <textarea
            id="cre-detail"
            className="surface-input w-full h-32 p-4 border rounded-2xl resize-none text-sm"
            placeholder={`${creativeData.category} 시간에 진행한 활동 내용과 학생 참여 모습을 적어주세요.`}
            value={creativeData.customInput}
            onChange={(e) => onChange({ ...creativeData, customInput: e.target.value })}
          />
        </div>
      )}

      <TransferNumbersInput value={transferNumbers} onChange={onTransferNumbersChange} tone="rose" />

      <StickyActionBar
        tone="rose"
        summaryText={`${creativeData.category} · ${creativeData.studentCount}명 × ${creativeData.sentencesPerStudent}문장`}
        estimatedCalls={estimateBatchCalls(creativeData.studentCount)}
        buttonLabel={`${creativeData.studentCount}명 분량 작성하기`}
        disabled={disableGenerate}
        isLoading={isGenerating}
        onAction={onGenerate}
      />
    </div>
  );
}
