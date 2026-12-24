import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, HelpCircle, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { loadCurriculumForGrade } from '../../../data/curriculum/loader';
import { parseSpecificPositionIndices } from '../../../services/subjectGenerator';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import type { EvalItem, GradeCurriculumMap, GradeLevel, LevelDef } from '../../../types/domain';
import { sumLevelCounts } from '../../../utils/evalLevels';
import { EvalUploadGuideModal, isEvalUploadGuideSeen } from './EvalUploadGuideModal';
import { StandardPickerPanel } from './StandardPickerPanel';

interface EvalItemCardProps {
  item: EvalItem;
  index: number;
  total: number;
  gradeLevel: GradeLevel;
  levelDef: LevelDef;
  isParsing: boolean;
  isParsingPlan: boolean;
  isEnrichingTopic?: boolean;
  onChange: (patch: Partial<EvalItem>) => void;
  onRemove: () => void;
  onUploadFile: (file: File) => void;
  onUploadPlanFile: (file: File, currentSubject: string) => void;
  onEnrichTopicWithAi?: () => void;
}

export function EvalItemCard({
  item,
  index,
  total,
  gradeLevel,
  levelDef,
  isParsing,
  isParsingPlan,
  isEnrichingTopic = false,
  onChange,
  onRemove,
  onUploadFile,
  onUploadPlanFile,
  onEnrichTopicWithAi,
}: EvalItemCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const planFileRef = useRef<HTMLInputElement>(null);
  const customStandards = useSettingsStore((s) => s.customStandards);
  const [showStandardPicker, setShowStandardPicker] = useState(false);
  const [showUploadGuide, setShowUploadGuide] = useState(false);
  const [showPlanDetail, setShowPlanDetail] = useState(false);
  const [guideMode, setGuideMode] = useState<'onboarding' | 'manual'>('manual');
  const [curriculum, setCurriculum] = useState<GradeCurriculumMap>({});

  useEffect(() => {
    let mounted = true;
    loadCurriculumForGrade(gradeLevel, customStandards).then((data) => {
      if (mounted) setCurriculum(data);
    });
    return () => {
      mounted = false;
    };
  }, [gradeLevel, customStandards]);

  const subjects = Object.keys(curriculum);
  const currentSubject = subjects.includes(item.subject) ? item.subject : subjects[0] || '국어';

  const selectedLines = useMemo(
    () =>
      item.achievementStandard
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [item.achievementStandard],
  );

  const toggleStandard = (line: string) => {
    const next = selectedLines.includes(line)
      ? selectedLines.filter((l) => l !== line)
      : [...selectedLines, line];
    onChange({ achievementStandard: next.join('\n') });
  };

  const totalStudents = sumLevelCounts(item.counts, levelDef);
  const levelLabelsText = levelDef.ids.map((id) => levelDef.labels[id]).join(' · ');

  const handleClickUpload = () => {
    if (!isEvalUploadGuideSeen()) {
      setGuideMode('onboarding');
      setShowUploadGuide(true);
      return;
    }
    fileRef.current?.click();
  };

  return (
    <div className="surface-card rounded-2xl border p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="pb-3 border-b border-slate-200/80 dark:border-slate-700/80 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-extrabold">
              평가요소 {index + 1}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              총 {totalStudents}명
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => planFileRef.current?.click()}
              disabled={isParsingPlan}
              className="px-2.5 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/50 text-teal-700 dark:text-teal-200 text-xs font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="1단계: 수행평가 계획(.hwpx/.docx/.pdf/.xlsx/.csv/.txt)에서 해당 과목 내용만 발췌해 AI 참고자료 및 NEIS 성취기준 매칭 도움자료로 활용"
            >
              {isParsingPlan ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}
              <span>수행평가 계획 파일 업로드</span>
            </button>
            <button
              type="button"
              onClick={handleClickUpload}
              disabled={isParsing}
              className="px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="2단계: NEIS [교과평가 - 교과별 평가] 엑셀(.xlsx/.csv)·한글(.hwpx)·워드(.docx) 파일 자동 인식 (개인정보 열 자동 제외)"
            >
              {isParsing ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              <span>NEIS - 교과평가 - 교과별 평가 파일 업로드</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setGuideMode('manual');
                setShowUploadGuide(true);
              }}
              className="nav-utility-btn px-2 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              title="평가표 불러오기 사용법 및 샘플 엑셀 다운로드"
              aria-label="평가표 불러오기 사용법"
            >
              <HelpCircle size={13} />
              <span className="hidden sm:inline">사용법</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,.docx,.hwpx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (fileRef.current) fileRef.current.value = '';
                if (file) onUploadFile(file);
              }}
            />
            <input
              ref={planFileRef}
              type="file"
              accept=".hwpx,.docx,.pdf,.xlsx,.csv,.txt,.hwp,.xls"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (planFileRef.current) planFileRef.current.value = '';
                if (file) onUploadPlanFile(file, currentSubject);
              }}
            />
            {total > 1 && (
              <button
                type="button"
                onClick={onRemove}
                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                title="평가요소 삭제"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-0.5 sm:text-right text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          <p>
            <span className="font-semibold text-teal-700 dark:text-teal-300">
              1) 수행평가 계획:
            </span>{' '}
            전체 계획표를 그대로 올려도{' '}
            <span className="font-bold text-teal-700 dark:text-teal-300">
              ‘{currentSubject}’ 내용만 자동 발췌
            </span>{' '}
            (AI 참고·성취기준 매칭 도움)
          </p>
          <p>
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              2) NEIS 평가표:
            </span>{' '}
            .xlsx·.csv·.hwpx·.docx 지원 (.xls는 변환 안내) · 현재 인식 기준:{' '}
            <span className="font-bold text-indigo-700 dark:text-indigo-300">{levelLabelsText}</span>
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <BookOpen size={14} className="text-indigo-500" />
            <span>2022 개정 성취기준 선택 ({gradeLevel}학년군)</span>
          </label>
          <button
            type="button"
            onClick={() => setShowStandardPicker((v) => !v)}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
          >
            {showStandardPicker ? '검색창 닫기' : '성취기준 검색·선택'}
          </button>
        </div>

        {showStandardPicker && (
          <StandardPickerPanel
            gradeLevel={gradeLevel}
            curriculum={curriculum}
            currentSubject={currentSubject}
            selectedLines={selectedLines}
            onSelectSubject={(subj) => onChange({ subject: subj })}
            onToggleStandard={toggleStandard}
          />
        )}

        <textarea
          value={item.achievementStandard}
          onChange={(e) => onChange({ achievementStandard: e.target.value })}
          rows={2}
          placeholder="선택된 성취기준이 표시되거나 직접 붙여넣을 수 있습니다."
          className="surface-input w-full p-3 border rounded-xl text-xs sm:text-sm leading-relaxed resize-y"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
            평가 과제 · 수업 관찰 내용
          </label>
          {item.performancePlanContext?.trim() && onEnrichTopicWithAi && (
            <button
              type="button"
              onClick={onEnrichTopicWithAi}
              disabled={isEnrichingTopic}
              className="px-2.5 py-1 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/50 text-teal-700 dark:text-teal-200 text-[11px] font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              title="업로드된 수행평가 계획의 단원명·교수학습 내용을 AI가 분석해 평가 과제·수업 관찰 내용을 구체적으로 정리합니다."
            >
              {isEnrichingTopic ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Sparkles size={12} />
              )}
              <span>{isEnrichingTopic ? '교수학습 내용 정리 중...' : 'AI로 교수학습 내용 상세화'}</span>
            </button>
          )}
        </div>
        <textarea
          value={item.topic}
          onChange={(e) => onChange({ topic: e.target.value })}
          rows={item.topic.includes('\n') || item.topic.length > 90 ? 4 : 2}
          placeholder="예: 분모가 같은 분수의 덧셈 원리를 그림으로 설명하고 실생활 문제를 해결하는 수행평가"
          className="surface-input w-full p-3 border rounded-xl text-xs sm:text-sm leading-relaxed resize-y"
        />
      </div>

      {item.performancePlanContext?.trim() && (
        <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/80 bg-teal-50/60 dark:bg-teal-950/35 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-teal-800 dark:text-teal-200 min-w-0">
              <FileText size={13} className="flex-shrink-0 text-teal-600 dark:text-teal-400" />
              <span className="truncate">
                AI 참고자료 · 수행평가 계획 ({item.subject || currentSubject})
                {item.performancePlanFileName ? ` · ${item.performancePlanFileName}` : ''}
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-teal-100 dark:bg-teal-900/70 text-[10px] font-bold text-teal-800 dark:text-teal-200 flex-shrink-0 tabular-nums">
                {(() => {
                  const lineCount =
                    item.performancePlanMeta?.matchedLineCount ??
                    item.performancePlanContext.trim().split('\n').filter(Boolean).length;
                  const filteredOtherSubjects = Boolean(
                    item.performancePlanMeta &&
                      (item.performancePlanMeta.detectedSubjectCount > 1 ||
                        item.performancePlanMeta.matchedLineCount <
                          item.performancePlanMeta.totalLineCount),
                  );
                  return filteredOtherSubjects
                    ? `다른 과목 제외됨 · 발췌 ${lineCount}줄`
                    : `발췌 ${lineCount}줄`;
                })()}
              </span>
              <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 flex-shrink-0 tabular-nums">
                {item.performancePlanContext.trim().length.toLocaleString()}자
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPlanDetail((v) => !v)}
                className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                {showPlanDetail ? '접기' : '내용 확인·수정'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    performancePlanContext: '',
                    performancePlanFileName: '',
                    performancePlanMeta: undefined,
                  })
                }
                className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                title="수행평가 계획 참고자료 제거"
                aria-label="수행평가 계획 참고자료 제거"
              >
                <X size={14} />
              </button>
            </div>
          </div>
          {showPlanDetail ? (
            <textarea
              value={item.performancePlanContext}
              onChange={(e) => onChange({ performancePlanContext: e.target.value })}
              rows={5}
              className="surface-input w-full p-2.5 border rounded-lg text-xs leading-relaxed resize-y"
              aria-label="수행평가 계획 AI 참고자료 내용"
            />
          ) : (
            <p className="text-[11px] text-teal-900/75 dark:text-teal-100/75 line-clamp-2 leading-relaxed">
              {item.performancePlanContext}
            </p>
          )}
          <p className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300">
            ※ 오른쪽 NEIS 평가표 업로드 시 이 계획의 성취기준과 단원별 교수학습 내용을 AI가 함께 분석해 ‘평가 과제 · 수업 관찰 내용’을 구체적으로 자동 작성합니다.
          </p>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            수준별 인원 배정 및 번호 지정
          </span>
          <span className="text-[11px] text-slate-400">번호를 비워두면 앞 번호부터 차례로 배치</span>
        </div>
        <div
          className={`grid grid-cols-2 ${
            levelDef.ids.length === 5
              ? 'sm:grid-cols-3 lg:grid-cols-5'
              : levelDef.ids.length === 4
                ? 'md:grid-cols-4'
                : 'md:grid-cols-3'
          } gap-2.5`}
        >
          {levelDef.ids.map((lvl) => {
            const countVal = Math.max(0, Number(item.counts[lvl]) || 0);
            const specifiedCount = parseSpecificPositionIndices(item.specificPositions[lvl]).length;
            const hasMorePositionsThanCount = specifiedCount > countVal;
            return (
              <div key={lvl} className="surface-subtle p-3 rounded-xl border space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                    {levelDef.labels[lvl]}
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={item.counts[lvl] ?? 0}
                      onChange={(e) =>
                        onChange({
                          counts: {
                            ...item.counts,
                            [lvl]: Math.max(0, parseInt(e.target.value, 10) || 0),
                          },
                        })
                      }
                      className="surface-input w-14 text-center py-1 px-1.5 border rounded-lg text-xs font-bold"
                      aria-label={`${levelDef.labels[lvl]} 인원수`}
                    />
                    <span className="text-[11px] text-slate-500">명</span>
                  </div>
                </div>
                <input
                  type="text"
                  value={item.specificPositions[lvl] || ''}
                  onChange={(e) =>
                    onChange({
                      specificPositions: {
                        ...item.specificPositions,
                        [lvl]: e.target.value,
                      },
                    })
                  }
                  placeholder="지정 번호 (예: 1, 4, 9)"
                  className="surface-input w-full px-2.5 py-1.5 border rounded-lg text-[11px]"
                  aria-label={`${levelDef.labels[lvl]} 지정 학생 번호`}
                />
                {hasMorePositionsThanCount && (
                  <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1">
                    <span>
                      지정 {specifiedCount}명 &gt; 인원 {countVal}명
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          counts: {
                            ...item.counts,
                            [lvl]: specifiedCount,
                          },
                        })
                      }
                      className="underline font-bold hover:text-amber-900 dark:hover:text-amber-100 cursor-pointer flex-shrink-0"
                    >
                      인원 맞추기
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <EvalUploadGuideModal
        open={showUploadGuide}
        levelDef={levelDef}
        mode={guideMode}
        onClose={() => setShowUploadGuide(false)}
        onPickFile={() => fileRef.current?.click()}
      />
    </div>
  );
}
