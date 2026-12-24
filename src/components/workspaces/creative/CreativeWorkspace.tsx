import { useMemo } from 'react';
import { useCreativeActions } from '../../../hooks/useCreativeActions';
import type { useToolsActions } from '../../../hooks/useToolsActions';
import type { GeminiRequestConfig } from '../../../services/geminiClient';
import { useUiStore } from '../../../stores/useUiStore';
import { useWorkspaceStore } from '../../../stores/useWorkspaceStore';
import { analyzeDuplicates } from '../../../utils/neis';
import { parseTransferNumbers } from '../../../utils/text';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { CreativeResultView } from './CreativeResultView';
import { CreativeSetupView } from './CreativeSetupView';

interface CreativeWorkspaceProps {
  config: GeminiRequestConfig;
  toolsAct: ReturnType<typeof useToolsActions>;
}

export function CreativeWorkspace({ config, toolsAct }: CreativeWorkspaceProps) {
  const step = useUiStore((s) => s.subStep.creative);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);
  const setShowOfficerModal = useUiStore((s) => s.setShowOfficerModal);

  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const transferNumbers = useWorkspaceStore((s) => s.transferNumbers);
  const creativeData = useWorkspaceStore((s) => s.creativeData);
  const creativeResults = useWorkspaceStore((s) => s.creativeResults);
  const tempCreativeResults = useWorkspaceStore((s) => s.tempCreativeResults);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);

  const setWritingStyle = useWorkspaceStore((s) => s.setWritingStyle);
  const setTransferNumbers = useWorkspaceStore((s) => s.setTransferNumbers);
  const setCreativeData = useWorkspaceStore((s) => s.setCreativeData);
  const setCreativeResults = useWorkspaceStore((s) => s.setCreativeResults);
  const setTempCreativeResults = useWorkspaceStore((s) => s.setTempCreativeResults);

  const transferList = useMemo(() => parseTransferNumbers(transferNumbers), [transferNumbers]);
  const creativeAct = useCreativeActions({ config, transferList });

  const creativeDuplicates = useMemo(
    () => analyzeDuplicates(creativeResults, (item, idx) => `${item.studentNo ?? idx + 1}번`),
    [creativeResults],
  );
  const tempCreativeDuplicates = useMemo(
    () => analyzeDuplicates(tempCreativeResults, (item, idx) => `${item.studentNo ?? idx + 1}번`),
    [tempCreativeResults],
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="workspace-accent-creative">
          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
            Creative Experiential Activities
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'setup'
              ? '창의적 체험활동 내용 구성'
              : `창의적 체험활동 작성 결과 (${creativeData.category})`}
          </h2>
        </div>
        <SubStepSwitch
          tone="rose"
          current={step}
          onChange={(s) => setSubStep((p) => ({ ...p, creative: s }))}
          steps={[
            { id: 'setup', label: '1. 활동 구성' },
            {
              id: 'result',
              label: '2. 생성 결과 · 모음',
              badge: tempCreativeResults.length || creativeResults.length,
            },
          ]}
        />
      </div>

      {step === 'setup' && <StylePresetBar style={writingStyle} onChange={setWritingStyle} />}

      {step === 'setup' ? (
        <CreativeSetupView
          creativeData={creativeData}
          transferNumbers={transferNumbers}
          isGenerating={creativeAct.isGenerating}
          onChange={setCreativeData}
          onTransferNumbersChange={setTransferNumbers}
          onOpenOfficerModal={() => setShowOfficerModal(true)}
          onGenerate={creativeAct.generateCreative}
        />
      ) : (
        <CreativeResultView
          creativeResults={creativeResults}
          tempCreativeResults={tempCreativeResults}
          creativeDuplicates={creativeDuplicates}
          tempCreativeDuplicates={tempCreativeDuplicates}
          byteLimit={creativeAct.byteLimit}
          copiedIds={copiedIds}
          busyAuditId={toolsAct.busyAuditId}
          isGenerating={creativeAct.isGenerating}
          isFixingBatch={toolsAct.isFixingBatch}
          batchFixFilter={toolsAct.batchFixFilter}
          remainingToResume={creativeAct.remainingToResume}
          onResumeGenerate={creativeAct.resumeCreative}
          onBatchFix={() =>
            toolsAct.handleBatchAuditFix(
              creativeResults,
              creativeAct.byteLimit,
              creativeDuplicates,
              (id, fixed) =>
                setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'cre',
              'all',
            )
          }
          onBatchFixSanitize={() =>
            toolsAct.handleBatchAuditFix(
              creativeResults,
              creativeAct.byteLimit,
              creativeDuplicates,
              (id, fixed) =>
                setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'cre',
              'sanitize',
            )
          }
          onBatchFixDedup={() =>
            toolsAct.handleBatchAuditFix(
              creativeResults,
              creativeAct.byteLimit,
              creativeDuplicates,
              (id, fixed) =>
                setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x))),
              'cre',
              'dedup',
            )
          }
          onBatchFixTempSanitize={() =>
            toolsAct.handleBatchAuditFix(
              tempCreativeResults,
              creativeAct.byteLimit,
              tempCreativeDuplicates,
              (id, fixed) =>
                setTempCreativeResults((prev) =>
                  prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)),
                ),
              'tc',
              'sanitize',
            )
          }
          onBatchFixTempDedup={() =>
            toolsAct.handleBatchAuditFix(
              tempCreativeResults,
              creativeAct.byteLimit,
              tempCreativeDuplicates,
              (id, fixed) =>
                setTempCreativeResults((prev) =>
                  prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)),
                ),
              'tc',
              'dedup',
            )
          }
          onAddMore={creativeAct.addMoreCreative}
          onMergeToTemp={creativeAct.mergeCreativeToTemp}
          onClearTemp={() =>
            askConfirm('통합 보관함에 모인 모든 창의체험 데이터가 비워집니다.', () => {
              setTempCreativeResults([]);
              setToast({ type: 'success', message: '통합 보관함이 비워졌습니다.' });
            })
          }
          onCopy={toolsAct.handleCopy}
          onEditChange={(id, text) =>
            setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text } : x)))
          }
          onToggleEdit={(id) =>
            setCreativeResults((prev) =>
              prev.map((x) => (x.id === id ? { ...x, isEditing: !x.isEditing } : x)),
            )
          }
          onRegenerate={creativeAct.regenerateCreative}
          onDelete={(id) =>
            askConfirm('이 창의체험 문장을 삭제할까요?', () => {
              setCreativeResults((prev) => prev.filter((x) => x.id !== id));
              setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
            })
          }
          onAuditFix={toolsAct.handleAuditFix}
          onUpdateCreativeText={(id, fixed) =>
            setCreativeResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)))
          }
          onUpdateTempText={(idx, fixed) =>
            setTempCreativeResults((prev) => prev.map((x, i) => (i === idx ? { ...x, text: fixed } : x)))
          }
          onExportRawExcel={() =>
            toolsAct.handleExportExcel('vibehong_창의체험', creativeResults, creativeAct.byteLimit)
          }
          onExportRawHwp={() =>
            toolsAct.handleExportHwp('vibehong_창의체험', creativeResults, creativeAct.byteLimit)
          }
          onExportTempExcel={() =>
            toolsAct.handleExportExcel('vibehong_창의체험_최종', tempCreativeResults, creativeAct.byteLimit)
          }
          onExportTempHwp={() =>
            toolsAct.handleExportHwp('vibehong_창의체험_최종', tempCreativeResults, creativeAct.byteLimit)
          }
        />
      )}
    </div>
  );
}

export default CreativeWorkspace;
