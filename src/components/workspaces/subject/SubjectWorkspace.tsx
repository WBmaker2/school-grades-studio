import { lazy, Suspense, useMemo, useRef } from 'react';
import { usePerformancePlanUpload } from '../../../hooks/usePerformancePlanUpload';
import { useSubjectActions } from '../../../hooks/useSubjectActions';
import type { useToolsActions } from '../../../hooks/useToolsActions';
import type { GeminiRequestConfig } from '../../../services/geminiClient';
import { useUiStore } from '../../../stores/useUiStore';
import { useWorkspaceStore } from '../../../stores/useWorkspaceStore';
import { evalItemHasContent, makeEvalItem, MAX_EVAL_ITEMS } from '../../../utils/evalLevels';
import { analyzeDuplicates } from '../../../utils/neis';
import { parseTransferNumbers } from '../../../utils/text';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { SubjectResultView } from './SubjectResultView';
import { SubjectSetupView } from './SubjectSetupView';

const UploadPreviewModal = lazy(() =>
  import('../../modals/UploadPreviewModal').then((m) => ({ default: m.UploadPreviewModal })),
);
const EvalUploadIssueModal = lazy(() =>
  import('./EvalUploadIssueModal').then((m) => ({ default: m.EvalUploadIssueModal })),
);
const PerformancePlanModal = lazy(() =>
  import('./PerformancePlanModal').then((m) => ({ default: m.PerformancePlanModal })),
);

interface SubjectWorkspaceProps {
  config: GeminiRequestConfig;
  toolsAct: ReturnType<typeof useToolsActions>;
}

export function SubjectWorkspace({ config, toolsAct }: SubjectWorkspaceProps) {
  const step = useUiStore((s) => s.subStep.subject);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const levelMode = useWorkspaceStore((s) => s.levelMode);
  const levelNames = useWorkspaceStore((s) => s.levelNames);
  const transferNumbers = useWorkspaceStore((s) => s.transferNumbers);
  const subjectData = useWorkspaceStore((s) => s.subjectData);
  const subjectResults = useWorkspaceStore((s) => s.subjectResults);
  const tempSubjectResults = useWorkspaceStore((s) => s.tempSubjectResults);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);

  const setWritingStyle = useWorkspaceStore((s) => s.setWritingStyle);
  const setLevelMode = useWorkspaceStore((s) => s.setLevelMode);
  const setLevelNames = useWorkspaceStore((s) => s.setLevelNames);
  const setTransferNumbers = useWorkspaceStore((s) => s.setTransferNumbers);
  const setSubjectData = useWorkspaceStore((s) => s.setSubjectData);
  const setSubjectResults = useWorkspaceStore((s) => s.setSubjectResults);
  const setTempSubjectResults = useWorkspaceStore((s) => s.setTempSubjectResults);
  const setCopiedIds = useWorkspaceStore((s) => s.setCopiedIds);

  const transferList = useMemo(() => parseTransferNumbers(transferNumbers), [transferNumbers]);
  const subjectAct = useSubjectActions({ config, transferList });
  const planAct = usePerformancePlanUpload();
  const retryFileInputRef = useRef<HTMLInputElement>(null);
  const retryItemIdRef = useRef<string>('');

  const subjectDuplicates = useMemo(
    () => analyzeDuplicates(subjectResults, (item, idx) => `${(item.position ?? idx) + 1}번`),
    [subjectResults],
  );
  const tempSubjectDuplicates = useMemo(
    () => analyzeDuplicates(tempSubjectResults, (item, idx) => `${item.studentNo ?? idx + 1}번`),
    [tempSubjectResults],
  );
  const activeEvalIndices = useMemo(
    () =>
      subjectData.items
        .map((it, idx) => (evalItemHasContent(it) ? idx : -1))
        .filter((idx) => idx >= 0),
    [subjectData.items],
  );

  if (!gradeLevel) return null;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="workspace-accent-subject">
          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
            Subject Assessment
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'setup' ? '교과평가 기준 입력' : '교과평가 작성 결과 · 점검'}
          </h2>
        </div>
        <SubStepSwitch
          tone="indigo"
          current={step}
          onChange={(s) => setSubStep((p) => ({ ...p, subject: s }))}
          steps={[
            { id: 'setup', label: '1. 기준 입력' },
            {
              id: 'result',
              label: '2. 생성 결과 · 모음',
              badge: tempSubjectResults.length || subjectResults.length,
            },
          ]}
        />
      </div>

      {step === 'setup' && <StylePresetBar style={writingStyle} onChange={setWritingStyle} />}

      {step === 'setup' ? (
        <SubjectSetupView
          gradeLevel={gradeLevel}
          subjectData={subjectData}
          levelMode={levelMode}
          levelNames={levelNames}
          levelDef={subjectAct.levelDef}
          levelDuplicated={subjectAct.levelDuplicated}
          randomPick={subjectAct.randomPick}
          transferNumbers={transferNumbers}
          isGenerating={subjectAct.isGenerating}
          isParsingFile={subjectAct.isParsingFile}
          isParsingPlan={planAct.isParsingPlan}
          enrichingItemId={subjectAct.enrichingItemId}
          onLevelModeChange={setLevelMode}
          onLevelNameChange={(id, val) => setLevelNames((prev) => ({ ...prev, [id]: val }))}
          onUpdateItem={(id, patch) =>
            setSubjectData((prev) => ({
              items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
            }))
          }
          onAddItem={() =>
            setSubjectData((prev) =>
              prev.items.length >= MAX_EVAL_ITEMS
                ? prev
                : { items: [...prev.items, makeEvalItem()] },
            )
          }
          onRemoveItem={(id) =>
            setSubjectData((prev) =>
              prev.items.length <= 1 ? prev : { items: prev.items.filter((it) => it.id !== id) },
            )
          }
          onUploadFile={subjectAct.handleUploadEvalFile}
          onUploadPlanFile={planAct.handleUploadPlanFile}
          onEnrichTopicWithAi={subjectAct.enrichCardTopicWithAi}
          onRandomPickChange={subjectAct.setRandomItemCount}
          onTransferNumbersChange={setTransferNumbers}
          onGenerate={subjectAct.generateSubject}
        />
      ) : (
        <SubjectResultView
          subjectResults={subjectResults}
          tempSubjectResults={tempSubjectResults}
          subjectDuplicates={subjectDuplicates}
          tempSubjectDuplicates={tempSubjectDuplicates}
          activeEvalIndices={activeEvalIndices}
          copiedIds={copiedIds}
          busyAuditId={toolsAct.busyAuditId}
          isGenerating={subjectAct.isGenerating}
          isFixingBatch={toolsAct.isFixingBatch}
          batchFixFilter={toolsAct.batchFixFilter}
          regeneratingPosition={subjectAct.regeneratingPosition}
          regeneratingStudentStep={subjectAct.regeneratingStudentStep}
          canResume={subjectAct.canResume}
          onResumeGenerate={subjectAct.resumeSubject}
          onRegenerateAll={() => {
            if (subjectResults.length > 0) {
              askConfirm(
                '현재 생성된 교과 평어를 모두 지우고, 1단계 입력 기준으로 전체 새로 생성할까요?',
                () => {
                  void subjectAct.generateSubject();
                },
              );
            } else {
              void subjectAct.generateSubject();
            }
          }}
          onRegenerateStudent={(position) => {
            void subjectAct.regenerateStudent(position);
          }}
          onBatchFix={() =>
            toolsAct.handleBatchAuditFix(
              subjectResults,
              1500,
              subjectDuplicates,
              (id, fixed) =>
                setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'subj',
              'all',
            )
          }
          onBatchFixSanitize={() =>
            toolsAct.handleBatchAuditFix(
              subjectResults,
              1500,
              subjectDuplicates,
              (id, fixed) =>
                setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'subj',
              'sanitize',
            )
          }
          onBatchFixDedup={() =>
            toolsAct.handleBatchAuditFix(
              subjectResults,
              1500,
              subjectDuplicates,
              (id, fixed) =>
                setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'subj',
              'dedup',
            )
          }
          onBatchFixTempSanitize={() =>
            toolsAct.handleBatchAuditFix(
              tempSubjectResults,
              1500,
              tempSubjectDuplicates,
              (id, fixed) =>
                setTempSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'ts',
              'sanitize',
            )
          }
          onBatchFixTempDedup={() =>
            toolsAct.handleBatchAuditFix(
              tempSubjectResults,
              1500,
              tempSubjectDuplicates,
              (id, fixed) =>
                setTempSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'ts',
              'dedup',
            )
          }
          onAddMore={subjectAct.addMoreSubject}
          onResetCopied={() => {
            setCopiedIds({});
            setToast({ type: 'success', message: '복사 완료 표시를 초기화했습니다.' });
          }}
          onMergeToTemp={subjectAct.mergeSubjectToTemp}
          onClearTemp={() =>
            askConfirm('통합 보관함에 모인 모든 교과 평가 데이터가 비워집니다.', () => {
              setTempSubjectResults([]);
              setToast({ type: 'success', message: '통합 보관함이 비워졌습니다.' });
            })
          }
          onCopy={toolsAct.handleCopy}
          onEditChange={(id, text) =>
            setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text } : x)))
          }
          onToggleEdit={(id) =>
            setSubjectResults((prev) =>
              prev.map((x) => (x.id === id ? { ...x, isEditing: !x.isEditing } : x)),
            )
          }
          onRegenerate={subjectAct.regenerateSubject}
          onDelete={(id) =>
            askConfirm('이 교과 평가 문장을 삭제할까요?', () => {
              setSubjectResults((prev) => prev.filter((x) => x.id !== id));
              setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
            })
          }
          onAuditFix={toolsAct.handleAuditFix}
          onUpdateSubjectText={(id, fixed) =>
            setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)))
          }
          onUpdateTempText={(idx, fixed) =>
            setTempSubjectResults((prev) => prev.map((x, i) => (i === idx ? { ...x, text: fixed } : x)))
          }
          onExportExcel={() => toolsAct.handleExportExcel('vibehong_교과평가', tempSubjectResults, 1500)}
          onExportHwp={() => toolsAct.handleExportHwp('vibehong_교과평가', tempSubjectResults, 1500)}
        />
      )}

      <input
        ref={retryFileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.docx,.hwpx"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (retryFileInputRef.current) retryFileInputRef.current.value = '';
          if (file && retryItemIdRef.current) {
            void subjectAct.handleUploadEvalFile(file, retryItemIdRef.current);
          }
        }}
      />

      {subjectAct.uploadIssue && (
        <Suspense fallback={null}>
          <EvalUploadIssueModal
            issue={subjectAct.uploadIssue}
            levelDef={subjectAct.levelDef}
            onClose={subjectAct.dismissUploadIssue}
            onRetryPickFile={(itemId) => {
              retryItemIdRef.current = itemId;
              retryFileInputRef.current?.click();
            }}
            onApplyLevelsAndReparse={subjectAct.applyDetectedLevelsAndReparse}
            onContinueWithPartialMeta={subjectAct.continueWithPartialMeta}
          />
        </Suspense>
      )}

      {planAct.planPreview && (
        <Suspense fallback={null}>
          <PerformancePlanModal
            preview={planAct.planPreview}
            onClose={() => planAct.setPlanPreview(null)}
            onSelectSubject={planAct.changePlanSubject}
            onChangeText={planAct.updatePlanText}
            onApply={planAct.applyPlanPreview}
          />
        </Suspense>
      )}

      {subjectAct.uploadPreview && (
        <Suspense fallback={null}>
          <UploadPreviewModal
            preview={subjectAct.uploadPreview}
            levelDef={subjectAct.levelDef}
            onChange={subjectAct.setUploadPreview}
            onApply={subjectAct.applyUploadPreview}
            onRerunAiEnrich={subjectAct.rerunAiTopicEnrich}
            onCancelAiEnrich={subjectAct.cancelAiTopicEnrich}
          />
        </Suspense>
      )}
    </div>
  );
}

export default SubjectWorkspace;
