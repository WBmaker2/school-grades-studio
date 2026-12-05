import type { SubStepState, WorkspaceId } from '../../types/domain';
import type { DuplicateInfo } from '../../types/neis';
import type { useBehaviorActions } from '../../hooks/useBehaviorActions';
import type { useCreativeActions } from '../../hooks/useCreativeActions';
import type { useSubjectActions } from '../../hooks/useSubjectActions';
import type { useToolsActions } from '../../hooks/useToolsActions';
import type { useWorkspaceStorage } from '../../hooks/useWorkspaceStorage';
import type { ToastMessage } from '../../types/neis';
import { makeEvalItem, MAX_EVAL_ITEMS } from '../../utils/evalLevels';
import { BehaviorWorkspace } from '../workspaces/behavior/BehaviorWorkspace';
import { CreativeWorkspace } from '../workspaces/creative/CreativeWorkspace';
import { SubjectWorkspace } from '../workspaces/subject/SubjectWorkspace';
import { ToolsWorkspace } from '../workspaces/tools/ToolsWorkspace';
import { StudioFooter } from './StudioFooter';

interface StudioMainContentProps {
  workspace: WorkspaceId;
  subStep: SubStepState;
  setSubStep: React.Dispatch<React.SetStateAction<SubStepState>>;
  storage: ReturnType<typeof useWorkspaceStorage>;
  subjectAct: ReturnType<typeof useSubjectActions>;
  behaviorAct: ReturnType<typeof useBehaviorActions>;
  creativeAct: ReturnType<typeof useCreativeActions>;
  toolsAct: ReturnType<typeof useToolsActions>;
  duplicates: {
    subject: Record<string | number, DuplicateInfo>;
    tempSubject: Record<string | number, DuplicateInfo>;
    creative: Record<string | number, DuplicateInfo>;
    tempCreative: Record<string | number, DuplicateInfo>;
    similar: Record<string | number, DuplicateInfo>;
  };
  setToast: (msg: ToastMessage | null) => void;
  askConfirm: (message: string, onConfirm: () => void) => void;
  onOpenOfficerModal: () => void;
}

export function StudioMainContent({
  workspace,
  subStep,
  setSubStep,
  storage,
  subjectAct,
  behaviorAct,
  creativeAct,
  toolsAct,
  duplicates,
  setToast,
  askConfirm,
  onOpenOfficerModal,
}: StudioMainContentProps) {
  if (!storage.gradeLevel) return null;

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-5 py-4 sm:py-6">
      <div className="studio-card studio-workspace-container rounded-3xl min-h-[600px] p-4 sm:p-6 lg:p-7">
        {workspace === 'subject' && (
          <SubjectWorkspace
            step={subStep.subject}
            onStepChange={(s) => setSubStep((p) => ({ ...p, subject: s }))}
            gradeLevel={storage.gradeLevel}
            subjectData={storage.subjectData}
            subjectResults={storage.subjectResults}
            tempSubjectResults={storage.tempSubjectResults}
            subjectDuplicates={duplicates.subject}
            tempSubjectDuplicates={duplicates.tempSubject}
            levelMode={storage.levelMode}
            levelNames={storage.levelNames}
            levelDef={subjectAct.levelDef}
            levelDuplicated={subjectAct.levelDuplicated}
            randomPick={subjectAct.randomPick}
            transferNumbers={storage.transferNumbers}
            copiedIds={storage.copiedIds}
            busyAuditId={toolsAct.busyAuditId}
            isGenerating={subjectAct.isGenerating}
            isParsingFile={subjectAct.isParsingFile}
            onLevelModeChange={storage.setLevelMode}
            onLevelNameChange={(id, val) => storage.setLevelNames((prev) => ({ ...prev, [id]: val }))}
            onUpdateItem={(id, patch) =>
              storage.setSubjectData((prev) => ({
                items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
              }))
            }
            onAddItem={() =>
              storage.setSubjectData((prev) =>
                prev.items.length >= MAX_EVAL_ITEMS
                  ? prev
                  : { items: [...prev.items, makeEvalItem()] },
              )
            }
            onRemoveItem={(id) =>
              storage.setSubjectData((prev) =>
                prev.items.length <= 1 ? prev : { items: prev.items.filter((it) => it.id !== id) },
              )
            }
            onUploadFile={subjectAct.handleUploadEvalFile}
            onRandomPickChange={subjectAct.setRandomItemCount}
            onTransferNumbersChange={storage.setTransferNumbers}
            onGenerate={subjectAct.generateSubject}
            onAddMore={subjectAct.addMoreSubject}
            onResetCopied={() => {
              storage.setCopiedIds({});
              setToast({ type: 'success', message: '복사 완료 표시를 초기화했습니다.' });
            }}
            onMergeToTemp={subjectAct.mergeSubjectToTemp}
            onClearTemp={() =>
              askConfirm('최종 저장소에 모인 모든 교과 평가 데이터가 비워집니다.', () => {
                storage.setTempSubjectResults([]);
                setToast({ type: 'success', message: '최종 저장소가 비워졌습니다.' });
              })
            }
            onCopy={toolsAct.handleCopy}
            onEditChange={(id, text) =>
              storage.setSubjectResults((prev) => prev.map((x) => (x.id === id ? { ...x, text } : x)))
            }
            onToggleEdit={(id) =>
              storage.setSubjectResults((prev) =>
                prev.map((x) => (x.id === id ? { ...x, isEditing: !x.isEditing } : x)),
              )
            }
            onRegenerate={subjectAct.regenerateSubject}
            onDelete={(id) =>
              askConfirm('이 교과 평가 문장을 삭제할까요?', () => {
                storage.setSubjectResults((prev) => prev.filter((x) => x.id !== id));
                setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
              })
            }
            onAuditFix={toolsAct.handleAuditFix}
            onUpdateSubjectText={(id, fixed) =>
              storage.setSubjectResults((prev) =>
                prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)),
              )
            }
            onUpdateTempText={(idx, fixed) =>
              storage.setTempSubjectResults((prev) =>
                prev.map((x, i) => (i === idx ? { ...x, text: fixed } : x)),
              )
            }
            onExportExcel={() =>
              toolsAct.handleExportExcel('vibehong_교과평가', storage.tempSubjectResults, 1500)
            }
            onExportHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_교과평가',
                storage.tempSubjectResults.map((r) => r.text),
              )
            }
          />
        )}

        {workspace === 'behavior' && (
          <BehaviorWorkspace
            step={subStep.behavior}
            onStepChange={(s) => setSubStep((p) => ({ ...p, behavior: s }))}
            behaviorData={storage.behaviorData}
            behaviorResults={storage.behaviorResults}
            combinedBehaviorResult={storage.combinedBehaviorResult}
            summaryLevels={behaviorAct.summaryLevels}
            copiedIds={storage.copiedIds}
            busyAuditId={toolsAct.busyAuditId}
            isGenerating={behaviorAct.isGenerating}
            isRegeneratingSummary={behaviorAct.isRegeneratingSummary}
            onChangeData={storage.setBehaviorData}
            onToggleTag={behaviorAct.toggleTag}
            onResetTags={() => {
              storage.setBehaviorData((prev) => ({ ...prev, selectedTags: {} }));
              setToast({ type: 'success', message: '특성 키워드 선택이 초기화되었습니다.' });
            }}
            onGenerate={behaviorAct.generateBehavior}
            onAddMore={behaviorAct.addMoreBehavior}
            onExportExcel={() =>
              toolsAct.handleExportExcel('vibehong_행동발달', storage.behaviorResults, 1500)
            }
            onExportHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_행동발달_종합의견',
                storage.combinedBehaviorResult ||
                  storage.behaviorResults.map((r) => r.text).join(' '),
              )
            }
            onChangeSentence={(id, text) =>
              storage.setBehaviorResults((prev) =>
                prev.map((s) => (s.id === id ? { ...s, text } : s)),
              )
            }
            onCombine={() => {
              storage.setCombinedBehaviorResult(storage.behaviorResults.map((s) => s.text).join(' '));
              setToast({ type: 'success', message: '개별 문장이 한 문단으로 합쳐졌습니다.' });
            }}
            onRefreshSentence={behaviorAct.refreshBehavior}
            onCopy={toolsAct.handleCopy}
            onDeleteSentence={(id) =>
              askConfirm('이 행동발달 문장을 삭제할까요?', () => {
                storage.setBehaviorResults((prev) => {
                  const next = prev.filter((s) => s.id !== id);
                  storage.setCombinedBehaviorResult(next.map((s) => s.text).join(' '));
                  return next;
                });
                setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
              })
            }
            onChangeCombined={storage.setCombinedBehaviorResult}
            onChangeSummaryLevels={behaviorAct.setSummaryLevels}
            onRegenerateSummary={behaviorAct.regenerateSummary}
            onAuditFix={toolsAct.handleAuditFix}
            onApplySentenceAudit={(id, fixed) =>
              storage.setBehaviorResults((prev) => {
                const next = prev.map((x) => (x.id === id ? { ...x, text: fixed } : x));
                storage.setCombinedBehaviorResult(next.map((s) => s.text).join(' '));
                return next;
              })
            }
          />
        )}

        {workspace === 'creative' && (
          <CreativeWorkspace
            step={subStep.creative}
            onStepChange={(s) => setSubStep((p) => ({ ...p, creative: s }))}
            creativeData={storage.creativeData}
            creativeResults={storage.creativeResults}
            tempCreativeResults={storage.tempCreativeResults}
            creativeDuplicates={duplicates.creative}
            tempCreativeDuplicates={duplicates.tempCreative}
            byteLimit={creativeAct.byteLimit}
            transferNumbers={storage.transferNumbers}
            copiedIds={storage.copiedIds}
            busyAuditId={toolsAct.busyAuditId}
            isGenerating={creativeAct.isGenerating}
            onChangeData={storage.setCreativeData}
            onTransferNumbersChange={storage.setTransferNumbers}
            onOpenOfficerModal={onOpenOfficerModal}
            onGenerate={creativeAct.generateCreative}
            onAddMore={creativeAct.addMoreCreative}
            onMergeToTemp={creativeAct.mergeCreativeToTemp}
            onClearTemp={() =>
              askConfirm('최종 저장소에 모인 모든 창의체험 데이터가 비워집니다.', () => {
                storage.setTempCreativeResults([]);
                setToast({ type: 'success', message: '최종 저장소가 비워졌습니다.' });
              })
            }
            onCopy={toolsAct.handleCopy}
            onEditChange={(id, text) =>
              storage.setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text } : x)))
            }
            onToggleEdit={(id) =>
              storage.setCreativeResults((prev) =>
                prev.map((x) => (x.id === id ? { ...x, isEditing: !x.isEditing } : x)),
              )
            }
            onRegenerate={creativeAct.regenerateCreative}
            onDelete={(id) =>
              askConfirm('이 창의체험 문장을 삭제할까요?', () => {
                storage.setCreativeResults((prev) => prev.filter((x) => x.id !== id));
                setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
              })
            }
            onAuditFix={toolsAct.handleAuditFix}
            onUpdateCreativeText={(id, fixed) =>
              storage.setCreativeResults((prev) =>
                prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)),
              )
            }
            onUpdateTempText={(idx, fixed) =>
              storage.setTempCreativeResults((prev) =>
                prev.map((x, i) => (i === idx ? { ...x, text: fixed } : x)),
              )
            }
            onExportRawExcel={() =>
              toolsAct.handleExportExcel(
                'vibehong_창의체험',
                storage.creativeResults,
                creativeAct.byteLimit,
              )
            }
            onExportRawHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_창의체험',
                storage.creativeResults.map((r) => r.text),
              )
            }
            onExportTempExcel={() =>
              toolsAct.handleExportExcel(
                'vibehong_창의체험_최종',
                storage.tempCreativeResults,
                creativeAct.byteLimit,
              )
            }
            onExportTempHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_창의체험_최종',
                storage.tempCreativeResults.map((r) => r.text),
              )
            }
          />
        )}

        {workspace === 'tools' && (
          <ToolsWorkspace
            step={subStep.tools}
            onStepChange={(s) => setSubStep((p) => ({ ...p, tools: s }))}
            similarData={storage.similarSentenceData}
            similarResults={storage.similarSentenceResults}
            similarDuplicates={duplicates.similar}
            cumulativeData={storage.cumulativeData}
            cumulativeResults={storage.cumulativeResults}
            copiedIds={storage.copiedIds}
            busyAuditId={toolsAct.busyAuditId}
            isGeneratingSimilar={toolsAct.isGeneratingSimilar}
            isGeneratingCumulative={toolsAct.isGeneratingCumulative}
            onChangeSimilar={storage.setSimilarSentenceData}
            onGenerateSimilar={toolsAct.generateSimilar}
            onExportSimilarExcel={() =>
              toolsAct.handleExportExcel('vibehong_유사문장', storage.similarSentenceResults, 1500)
            }
            onExportSimilarHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_유사문장',
                storage.similarSentenceResults.map((r) => r.text),
              )
            }
            onUpdateSimilarText={(id, fixed) =>
              storage.setSimilarSentenceResults((prev) =>
                prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)),
              )
            }
            onChangeCumulative={storage.setCumulativeData}
            onGenerateCumulative={toolsAct.generateCumulative}
            onExportCumulativeExcel={() =>
              toolsAct.handleExportExcel('vibehong_누가기록', storage.cumulativeResults, 1500)
            }
            onExportCumulativeHwp={() =>
              toolsAct.handleExportHwp(
                'vibehong_누가기록',
                storage.cumulativeResults.map((r) => r.text),
              )
            }
            onCopy={toolsAct.handleCopy}
            onAuditFix={toolsAct.handleAuditFix}
          />
        )}

        <StudioFooter selectedModel={storage.selectedModel} lastSavedAt={storage.lastSavedAt} />
      </div>
    </main>
  );
}
