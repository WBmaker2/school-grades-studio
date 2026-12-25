import { useBehaviorActions } from '../../../hooks/useBehaviorActions';
import type { useToolsActions } from '../../../hooks/useToolsActions';
import type { GeminiRequestConfig } from '../../../services/geminiClient';
import { useUiStore } from '../../../stores/useUiStore';
import { useWorkspaceStore } from '../../../stores/useWorkspaceStore';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { BehaviorBatchView } from './BehaviorBatchView';
import { BehaviorResultView } from './BehaviorResultView';
import { BehaviorSetupView } from './BehaviorSetupView';

interface BehaviorWorkspaceProps {
  config: GeminiRequestConfig;
  toolsAct: ReturnType<typeof useToolsActions>;
}

export function BehaviorWorkspace({ config, toolsAct }: BehaviorWorkspaceProps) {
  const step = useUiStore((s) => s.subStep.behavior);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);

  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const behaviorData = useWorkspaceStore((s) => s.behaviorData);
  const behaviorResults = useWorkspaceStore((s) => s.behaviorResults);
  const combinedBehaviorResult = useWorkspaceStore((s) => s.combinedBehaviorResult);
  const behaviorBatchRows = useWorkspaceStore((s) => s.behaviorBatchRows);
  const behaviorBatchResults = useWorkspaceStore((s) => s.behaviorBatchResults);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);

  const setWritingStyle = useWorkspaceStore((s) => s.setWritingStyle);
  const setBehaviorData = useWorkspaceStore((s) => s.setBehaviorData);
  const setBehaviorResults = useWorkspaceStore((s) => s.setBehaviorResults);
  const setCombinedBehaviorResult = useWorkspaceStore((s) => s.setCombinedBehaviorResult);
  const setBehaviorBatchRows = useWorkspaceStore((s) => s.setBehaviorBatchRows);
  const setBehaviorBatchResults = useWorkspaceStore((s) => s.setBehaviorBatchResults);

  const behaviorAct = useBehaviorActions({ config });

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="workspace-accent-behavior">
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Behavior & Comprehensive Opinion
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'setup'
              ? '행동발달 관찰 요소 입력'
              : step === 'batch'
                ? '행동발달 학급 일괄 작성 (표)'
                : '행동발달 문장 · 종합의견 다듬기'}
          </h2>
        </div>
        <SubStepSwitch
          tone="emerald"
          current={step}
          onChange={(s) => setSubStep((p) => ({ ...p, behavior: s }))}
          steps={[
            { id: 'setup', label: '1. 단일 입력' },
            { id: 'result', label: '2. 종합의견', badge: behaviorResults.length },
            { id: 'batch', label: '3. 학급 일괄(표)', badge: behaviorBatchResults.length },
          ]}
        />
      </div>

      {step !== 'result' && <StylePresetBar style={writingStyle} onChange={setWritingStyle} />}

      {step === 'setup' ? (
        <BehaviorSetupView
          behaviorData={behaviorData}
          isGenerating={behaviorAct.isGenerating}
          onChange={setBehaviorData}
          onToggleTag={behaviorAct.toggleTag}
          onResetTags={() => {
            setBehaviorData((prev) => ({ ...prev, selectedTags: {} }));
            setToast({ type: 'success', message: '특성 키워드 선택이 초기화되었습니다.' });
          }}
          onGenerate={behaviorAct.generateBehavior}
        />
      ) : step === 'batch' ? (
        <BehaviorBatchView
          rows={behaviorBatchRows}
          results={behaviorBatchResults}
          copiedIds={copiedIds}
          busyAuditId={toolsAct.busyAuditId}
          isGenerating={behaviorAct.isGenerating}
          onChangeRows={setBehaviorBatchRows}
          onGenerateBatch={behaviorAct.generateBatch}
          onUpdateResultText={(id, text) =>
            setBehaviorBatchResults((prev) => prev.map((x) => (x.id === id ? { ...x, text } : x)))
          }
          onCopy={toolsAct.handleCopy}
          onExportExcel={() =>
            toolsAct.handleExportExcel('vibehong_행동발달_학급일괄', behaviorBatchResults, 1500)
          }
          onExportHwp={() =>
            toolsAct.handleExportHwp('vibehong_행동발달_학급일괄', behaviorBatchResults, 1500)
          }
          onAuditFix={toolsAct.handleAuditFix}
        />
      ) : (
        <BehaviorResultView
          results={behaviorResults}
          combinedResult={combinedBehaviorResult}
          summaryLevels={behaviorAct.summaryLevels}
          copiedIds={copiedIds}
          busyAuditId={toolsAct.busyAuditId}
          isGenerating={behaviorAct.isGenerating}
          isRegeneratingSummary={behaviorAct.isRegeneratingSummary}
          onAddMore={behaviorAct.addMoreBehavior}
          onExportExcel={() => toolsAct.handleExportExcel('vibehong_행동발달', behaviorResults, 1500)}
          onExportHwp={() =>
            toolsAct.handleExportHwp(
              'vibehong_행동발달_종합의견',
              combinedBehaviorResult || behaviorResults.map((r) => r.text).join(' '),
              1500,
            )
          }
          onChangeSentence={(id, text) =>
            setBehaviorResults((prev) => prev.map((s) => (s.id === id ? { ...s, text } : s)))
          }
          onCombine={(selectedIds) => {
            const selectedSet = selectedIds ? new Set(selectedIds.map(String)) : null;
            const picked = selectedSet
              ? behaviorResults.filter((s) => selectedSet.has(String(s.id)))
              : behaviorResults;
            if (picked.length === 0) {
              setToast({ type: 'error', message: '이어 붙일 문장을 1개 이상 선택해주세요.' });
              return;
            }
            setCombinedBehaviorResult(picked.map((s) => s.text).join(' '));
            setToast({
              type: 'success',
              message: `선택한 ${picked.length}개 문장을 한 문단으로 합쳤습니다.`,
            });
          }}
          onRefreshSentence={behaviorAct.refreshBehavior}
          onCopy={toolsAct.handleCopy}
          onDeleteSentence={(id) =>
            askConfirm('이 행동발달 문장을 삭제할까요?', () => {
              setBehaviorResults((prev) => {
                const next = prev.filter((s) => s.id !== id);
                setCombinedBehaviorResult(next.map((s) => s.text).join(' '));
                return next;
              });
              setToast({ type: 'success', message: '문장이 삭제되었습니다.' });
            })
          }
          onChangeCombined={setCombinedBehaviorResult}
          onChangeSummaryLevels={behaviorAct.setSummaryLevels}
          onRegenerateSummary={behaviorAct.regenerateSummary}
          onBackToSetup={() => setSubStep((p) => ({ ...p, behavior: 'setup' }))}
          onAuditFix={toolsAct.handleAuditFix}
          onApplySentenceAudit={(id, fixed) =>
            setBehaviorResults((prev) => {
              const next = prev.map((x) => (x.id === id ? { ...x, text: fixed } : x));
              setCombinedBehaviorResult(next.map((s) => s.text).join(' '));
              return next;
            })
          }
        />
      )}
    </div>
  );
}

export default BehaviorWorkspace;
