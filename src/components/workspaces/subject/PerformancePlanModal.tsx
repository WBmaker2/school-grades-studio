import { ArrowRight, FileText, ShieldCheck, Sparkles } from 'lucide-react';
import type { PerformancePlanPreviewState } from '../../../hooks/usePerformancePlanUpload';
import { ModalDialog } from '../../common/ModalDialog';

interface PerformancePlanModalProps {
  preview: PerformancePlanPreviewState | null;
  onClose: () => void;
  onSelectSubject: (subject: string) => void;
  onChangeText: (text: string) => void;
  onApply: () => void;
}

const METHOD_LABELS: Record<PerformancePlanPreviewState['extract']['method'], string> = {
  table: '표의 교과 열 기준 발췌',
  section: '과목 제목 섹션 기준 발췌',
  code: '성취기준 코드 기준 발췌',
  none: '일치하는 과목 구간 없음',
};

export function PerformancePlanModal({
  preview,
  onClose,
  onSelectSubject,
  onChangeText,
  onApply,
}: PerformancePlanModalProps) {
  if (!preview) return null;
  const { doc, selectedSubject, extract, editedText } = preview;
  const subjectOptions = doc.detectedSubjects.includes(selectedSubject)
    ? doc.detectedSubjects
    : [selectedSubject, ...doc.detectedSubjects];

  return (
    <ModalDialog
      open
      onClose={onClose}
      titleId="performance-plan-modal-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-teal-100 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 flex-shrink-0">
            <FileText size={18} />
          </div>
          <div>
            <h2
              id="performance-plan-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white"
            >
              수행평가 계획 참고자료 확인
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
              {doc.fileName} — 선택한 과목 내용만 추려 AI 평어 작성 시 참고자료로 활용합니다.
            </p>
          </div>
        </div>

        {doc.strippedPersonalInfo.length > 0 && (
          <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
            <ShieldCheck
              size={15}
              className="mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400"
            />
            <span>
              개인정보 보호를 위해 <strong>{doc.strippedPersonalInfo.join(', ')}</strong> 항목을
              브라우저에서 즉시 제외했습니다.
            </span>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            발췌할 과목 선택{' '}
            <span className="font-normal text-slate-400">
              (파일에서 감지된 과목 {doc.detectedSubjects.length}개)
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {subjectOptions.map((subj) => {
              const active = subj === selectedSubject;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => onSelectSubject(subj)}
                  aria-pressed={active}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-400'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </div>

        <div className="surface-subtle border rounded-xl p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
              <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 tabular-nums">
                전체 계획표 ({doc.detectedSubjects.length}개 과목 · {extract.totalLineCount}줄)
              </span>
              <ArrowRight size={13} className="text-slate-400 flex-shrink-0" />
              {extract.matchedLineCount > 0 ? (
                <>
                  <span className="px-2 py-0.5 rounded-lg bg-teal-600 text-white tabular-nums">
                    {selectedSubject}만 자동 발췌 ({extract.matchedLineCount}줄)
                  </span>
                  <ArrowRight size={13} className="text-slate-400 flex-shrink-0" />
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800">
                    <Sparkles size={12} />
                    <span>AI 참고자료로 전달</span>
                  </span>
                </>
              ) : (
                <span className="text-amber-600 dark:text-amber-400">
                  {selectedSubject} 관련 내용을 자동 분리하지 못했습니다.
                </span>
              )}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {METHOD_LABELS[extract.method]}
            </span>
          </div>
          <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1">
            <ShieldCheck size={13} className="flex-shrink-0" />
            <span>
              {extract.matchedLineCount > 0
                ? '브라우저에서 현재 과목만 먼저 분리하므로 다른 과목 내용은 AI로 전송되지 않습니다.'
                : '위에서 다른 과목을 선택하거나 아래 입력창에 해당 과목 내용만 붙여넣어 주세요.'}
            </span>
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="performance-plan-textarea"
              className="font-bold text-slate-700 dark:text-slate-200"
            >
              AI에 전달될 과목 참고자료 (편집 가능)
            </label>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {editedText.trim().length.toLocaleString()}자
              {extract.truncated ? ' · 일부 축약됨' : ''}
            </span>
          </div>
          <textarea
            id="performance-plan-textarea"
            value={editedText}
            onChange={(e) => onChangeText(e.target.value)}
            rows={8}
            placeholder="선택한 과목의 수행평가 요소·과제·평가 기준 내용이 여기에 표시됩니다. 필요 시 직접 수정하거나 불필요한 줄을 지워주세요."
            className="surface-input w-full p-3 border rounded-xl text-xs leading-relaxed resize-y"
          />
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            ※ 배점·시기·표 기호는 제외하고, AI가 학생이 어떤 평가를 받았는지 구체적인 관찰 평어로 녹여내도록 안내합니다.
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            disabled={!editedText.trim()}
            onClick={onApply}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 cursor-pointer disabled:opacity-50"
          >
            참고자료로 적용하기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
