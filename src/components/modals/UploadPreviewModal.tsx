import { Loader2, RefreshCw, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import type { LevelDef } from '../../types/domain';
import type { StandardMatchSource, UploadPreviewState } from '../../types/neis';
import { ModalDialog } from '../common/ModalDialog';

const SOURCE_BADGE: Record<
  Exclude<StandardMatchSource, 'none'>,
  { label: string; className: string }
> = {
  plan: {
    label: '수행평가 계획 매칭',
    className:
      'bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800',
  },
  code: {
    label: '코드 매칭',
    className:
      'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800',
  },
  curriculum: {
    label: '교육과정 매칭',
    className:
      'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800',
  },
};

interface UploadPreviewModalProps {
  preview: UploadPreviewState | null;
  levelDef: LevelDef;
  onChange: (next: UploadPreviewState | null) => void;
  onApply: () => void;
  onRerunAiEnrich?: () => void;
  onCancelAiEnrich?: () => void;
}

export function UploadPreviewModal({
  preview,
  levelDef,
  onChange,
  onApply,
  onRerunAiEnrich,
  onCancelAiEnrich,
}: UploadPreviewModalProps) {
  if (!preview) return null;
  const levelLabelsText = levelDef.ids.map((id) => levelDef.labels[id]).join('·');
  const isAiLoading = preview.aiEnrichStatus === 'loading';
  const hasPlanContext = Boolean(preview.planContext?.trim());

  return (
    <ModalDialog
      open={Boolean(preview)}
      onClose={() => onChange(null)}
      titleId="upload-preview-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div>
          <h1 id="upload-preview-title" className="text-xl font-extrabold text-slate-900 dark:text-white">
            평가표 인식 결과
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {preview.fileName} — 인식된 내용을 검토한 뒤 설정에 적용하세요.
          </p>
        </div>

        {preview.strippedPersonalInfo && preview.strippedPersonalInfo.length > 0 && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
            <ShieldCheck size={15} className="mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              개인정보 보호를 위해 <strong>{preview.strippedPersonalInfo.join(', ')}</strong> 항목을 브라우저
              메모리에서 즉시 제외하고 번호·등급 정보만 안전하게 불러왔습니다.
            </span>
          </div>
        )}

        {preview.missingNumbers.length > 0 && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
            파일에서 {preview.missingNumbers.join(', ')}번이 결번으로 확인되어 전학생 번호에 자동 추가됩니다.
          </div>
        )}

        {preview.levelMappingNotice && (
          <div className="bg-sky-50 dark:bg-sky-950/45 border border-sky-200 dark:border-sky-800 rounded-xl p-3 text-xs font-semibold text-sky-800 dark:text-sky-200 flex items-start gap-2">
            <Sparkles size={15} className="mt-0.5 flex-shrink-0 text-sky-600 dark:text-sky-400" />
            <span>{preview.levelMappingNotice}</span>
          </div>
        )}

        {hasPlanContext && isAiLoading && (
          <div className="bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 text-xs font-semibold text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <Loader2 size={15} className="mt-0.5 flex-shrink-0 text-indigo-600 dark:text-indigo-400 animate-spin" />
              <span>
                {preview.aiEnrichMessage ||
                  'AI가 수행평가 계획의 단원명·교수학습 내용을 참고해 평가 과제·수업 관찰 내용을 구체적으로 정리하고 있습니다...'}
              </span>
            </div>
            {onCancelAiEnrich && (
              <button
                type="button"
                onClick={onCancelAiEnrich}
                className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-slate-700 flex-shrink-0 cursor-pointer"
              >
                건너뛰기
              </button>
            )}
          </div>
        )}

        {hasPlanContext && preview.aiEnrichStatus === 'error' && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
            <span className="min-w-0">
              AI 교수학습 내용 상세화에 실패해 기본 인식 결과를 표시합니다. ({preview.aiEnrichMessage})
            </span>
            {onRerunAiEnrich && (
              <button
                type="button"
                onClick={onRerunAiEnrich}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 flex-shrink-0 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>다시 시도</span>
              </button>
            )}
          </div>
        )}

        {hasPlanContext && preview.aiEnrichStatus === 'no-key' && (
          <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-start gap-2">
            <Sparkles size={15} className="mt-0.5 flex-shrink-0 text-teal-600 dark:text-teal-400" />
            <span>
              {preview.aiEnrichMessage ||
                'API 키를 설정하면 AI가 수행평가 계획의 교수학습 내용을 분석해 평가 과제·수업 관찰 내용을 더 구체적으로 작성합니다.'}
            </span>
          </div>
        )}

        {preview.usedPlanAssist &&
          !isAiLoading &&
          preview.aiEnrichStatus !== 'error' &&
          preview.aiEnrichStatus !== 'no-key' &&
          (hasPlanContext ||
            (preview.planStandardCount ?? 0) > 0 ||
            preview.topicEnrichedFromPlan ||
            preview.aiEnrichStatus === 'done' ||
            preview.multiItems?.some((it) => it.topicEnrichedFromPlan)) && (
          <div className="bg-teal-50 dark:bg-teal-950/45 border border-teal-200 dark:border-teal-800 rounded-xl p-3 text-xs font-semibold text-teal-800 dark:text-teal-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Sparkles size={15} className="mt-0.5 flex-shrink-0 text-teal-600 dark:text-teal-400" />
              <span>
                {preview.aiEnrichStatus === 'done' && preview.aiEnrichMessage ? (
                  <>
                    {preview.aiEnrichMessage}{' '}
                    <span className="font-normal opacity-85">(아래에서 직접 수정할 수 있습니다)</span>
                  </>
                ) : (
                  <>
                    미리 올린 수행평가 계획
                    {(preview.planStandardCount ?? 0) > 0
                      ? `(성취기준 ${preview.planStandardCount}개)`
                      : ''}
                    을 참고해 NEIS 평가표의{' '}
                    <strong>성취기준 매칭과 단원·교수학습 내용</strong>을 보강했습니다. (아래에서 직접 수정할 수 있습니다)
                  </>
                )}
              </span>
            </div>
            {hasPlanContext && onRerunAiEnrich && (
              <button
                type="button"
                onClick={onRerunAiEnrich}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-teal-200 dark:border-teal-700 text-[11px] font-bold text-teal-700 dark:text-teal-200 hover:bg-teal-100/70 dark:hover:bg-slate-700 inline-flex items-center gap-1 flex-shrink-0 cursor-pointer"
                title="수행평가 계획의 단원명·교수학습 내용을 AI로 다시 분석해 구체화합니다."
              >
                <RefreshCw size={12} />
                <span>
                  {preview.aiEnrichStatus === 'done' ? 'AI로 다시 상세화' : 'AI로 교수학습 내용 상세화'}
                </span>
              </button>
            )}
          </div>
        )}

        {preview.multiItems ? (
          <div className="space-y-3">
            <p className="text-sm font-bold text-indigo-800 dark:text-indigo-300">
              평가요소 {preview.multiItems.length}개가 감지되었습니다. 적용 시 현재 항목이 이 구성으로 교체됩니다.
            </p>
            {preview.multiItems.map((it, i) => (
              <div key={i} className="surface-subtle border rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-white bg-indigo-600 px-3 py-1 rounded-full">
                    평가요소 {i + 1} · {it.label}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...preview,
                        multiItems: preview.multiItems!.filter((_, j) => j !== i),
                      })
                    }
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="이 평가요소 제외"
                  >
                    <XCircle size={16} />
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-indigo-700 dark:text-indigo-300">성취기준</span>
                    {it.standardSource && it.standardSource !== 'none' && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${SOURCE_BADGE[it.standardSource].className}`}
                      >
                        {SOURCE_BADGE[it.standardSource].label}
                      </span>
                    )}
                  </div>
                  <textarea
                    value={it.standard}
                    onChange={(e) =>
                      onChange({
                        ...preview,
                        multiItems: preview.multiItems!.map((x, j) =>
                          j === i ? { ...x, standard: e.target.value } : x,
                        ),
                      })
                    }
                    className="surface-input w-full h-14 p-2.5 border rounded-xl text-xs leading-relaxed"
                    placeholder="자동 매칭된 성취기준이 없다면 직접 입력하거나 수행평가 계획을 먼저 업로드하세요."
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      평가 과제 · 수업 관찰 내용
                    </span>
                    {it.topicEnrichedFromPlan && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                          it.topicEnrichedSource === 'ai'
                            ? 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800'
                            : 'bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800'
                        }`}
                      >
                        {it.topicEnrichedSource === 'ai'
                          ? 'AI · 수행평가 계획 교수학습 내용 반영'
                          : '수행평가 계획 교수학습 내용 반영'}
                      </span>
                    )}
                  </div>
                  <textarea
                    value={it.topic}
                    onChange={(e) =>
                      onChange({
                        ...preview,
                        multiItems: preview.multiItems!.map((x, j) =>
                          j === i ? { ...x, topic: e.target.value } : x,
                        ),
                      })
                    }
                    className={`surface-input w-full p-2.5 border rounded-xl text-xs leading-relaxed ${
                      it.topicEnrichedFromPlan ? 'h-28' : 'h-16'
                    }`}
                    placeholder="평가요소(평가 내용)"
                  />
                </div>
                <div
                  className={`grid grid-cols-2 ${
                    levelDef.ids.length === 5
                      ? 'sm:grid-cols-3 lg:grid-cols-5'
                      : levelDef.ids.length === 4
                        ? 'sm:grid-cols-4'
                        : 'sm:grid-cols-3'
                  } gap-2`}
                >
                  {levelDef.ids.map((lvl) => (
                    <div key={lvl} className="surface-card border rounded-xl p-2 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {levelDef.labels[lvl]}
                      </span>{' '}
                      <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">
                        {it.counts[lvl] || 0}명
                      </span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                        {it.positions[lvl] ? `번호: ${it.positions[lvl]}` : '-'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                인식된 성취기준 ({preview.standards.length}개)
              </p>
              {preview.standards.length > 0 ? (
                <ul className="space-y-1.5">
                  {preview.standards.map((s, i) => (
                    <li
                      key={i}
                      className="text-xs bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 rounded-xl p-2.5 flex justify-between items-start gap-2"
                    >
                      <span className="leading-relaxed">{s}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...preview,
                            standards: preview.standards.filter((_, j) => j !== i),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600 flex-shrink-0 cursor-pointer"
                        title="제외"
                      >
                        <XCircle size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">성취기준 코드를 찾지 못했습니다. (기존 설정 유지)</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  평가 과제 · 수업 관찰 내용
                </p>
                {preview.topicEnrichedFromPlan && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                      preview.topicEnrichedSource === 'ai'
                        ? 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800'
                        : 'bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800'
                    }`}
                  >
                    {preview.topicEnrichedSource === 'ai'
                      ? 'AI · 수행평가 계획 교수학습 내용 반영'
                      : '수행평가 계획 교수학습 내용 반영'}
                  </span>
                )}
              </div>
              <textarea
                value={preview.topicText}
                onChange={(e) => onChange({ ...preview, topicText: e.target.value })}
                className={`surface-input w-full p-3 border rounded-xl text-xs leading-relaxed ${
                  preview.topicEnrichedFromPlan ? 'h-28' : 'h-20'
                }`}
                placeholder="인식된 평가요소가 없습니다. 직접 입력하거나 비워두면 기존 설정이 유지됩니다."
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">번호별 수준 분포</p>
                {preview.ratingCols.length > 1 && (
                  <select
                    value={preview.selectedCol}
                    onChange={(e) => onChange({ ...preview, selectedCol: parseInt(e.target.value, 10) })}
                    className="surface-input text-xs border rounded-lg p-1.5 font-semibold cursor-pointer"
                  >
                    {preview.ratingCols.map((c, i) => (
                      <option key={i} value={i}>
                        {c.label} — {c.studentCount}명
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {preview.ratingCols.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {levelDef.ids.map((lvl) => {
                    const col = preview.ratingCols[preview.selectedCol];
                    return (
                      <div key={lvl} className="surface-subtle border rounded-xl p-2.5 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {levelDef.labels[lvl]}
                        </span>{' '}
                        <span className="text-indigo-600 dark:text-indigo-400 font-extrabold">
                          {col.counts[lvl] || 0}명
                        </span>
                        <p className="text-slate-500 dark:text-slate-400 mt-1 break-all">
                          {col.positions[lvl] ? `번호: ${col.positions[lvl]}` : '-'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  수준({levelLabelsText}) 표를 찾지 못했습니다. (기존 설정 유지)
                </p>
              )}
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => onChange(null)}
            className="px-5 py-2.5 rounded-xl font-semibold text-sm text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={onApply}
            className="px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 transition-all shadow-md cursor-pointer"
          >
            설정에 적용하기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
