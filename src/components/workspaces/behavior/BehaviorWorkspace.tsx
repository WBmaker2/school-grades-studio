import type { BehaviorData, BehaviorResultItem, BehaviorSummaryLevels } from '../../../types/domain';
import type { AuditFixMode, NeisWarning } from '../../../types/neis';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { BehaviorResultView } from './BehaviorResultView';
import { BehaviorSetupView } from './BehaviorSetupView';

interface BehaviorWorkspaceProps {
  step: 'setup' | 'result';
  onStepChange: (step: 'setup' | 'result') => void;
  behaviorData: BehaviorData;
  behaviorResults: BehaviorResultItem[];
  combinedBehaviorResult: string;
  summaryLevels: BehaviorSummaryLevels;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isRegeneratingSummary: boolean;
  onChangeData: (next: BehaviorData) => void;
  onToggleTag: (tag: string) => void;
  onResetTags: () => void;
  onGenerate: () => void;
  onAddMore: (count: number) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
  onChangeSentence: (id: string | number, text: string) => void;
  onCombine: () => void;
  onRefreshSentence: (id: string | number, text: string) => void;
  onCopy: (text: string, trackId?: string) => void;
  onDeleteSentence: (id: string | number) => void;
  onChangeCombined: (text: string) => void;
  onChangeSummaryLevels: (next: BehaviorSummaryLevels) => void;
  onRegenerateSummary: () => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[] },
  ) => void;
  onApplySentenceAudit: (id: string | number, fixed: string) => void;
}

export function BehaviorWorkspace(props: BehaviorWorkspaceProps) {
  const { step, onStepChange, behaviorResults } = props;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div>
          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
            Behavior & Comprehensive Opinion
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'setup' ? '행동발달 관찰 요소 입력' : '행동발달 문장 · 종합의견 다듬기'}
          </h2>
        </div>
        <SubStepSwitch
          tone="emerald"
          current={step}
          onChange={onStepChange}
          steps={[
            { id: 'setup', label: '1. 관찰 입력' },
            { id: 'result', label: '2. 결과 · 종합의견', badge: behaviorResults.length },
          ]}
        />
      </div>

      {step === 'setup' ? (
        <BehaviorSetupView
          behaviorData={props.behaviorData}
          isGenerating={props.isGenerating}
          onChange={props.onChangeData}
          onToggleTag={props.onToggleTag}
          onResetTags={props.onResetTags}
          onGenerate={props.onGenerate}
        />
      ) : (
        <BehaviorResultView
          results={props.behaviorResults}
          combinedResult={props.combinedBehaviorResult}
          summaryLevels={props.summaryLevels}
          copiedIds={props.copiedIds}
          busyAuditId={props.busyAuditId}
          isGenerating={props.isGenerating}
          isRegeneratingSummary={props.isRegeneratingSummary}
          onAddMore={props.onAddMore}
          onExportExcel={props.onExportExcel}
          onExportHwp={props.onExportHwp}
          onChangeSentence={props.onChangeSentence}
          onCombine={props.onCombine}
          onRefreshSentence={props.onRefreshSentence}
          onCopy={props.onCopy}
          onDeleteSentence={props.onDeleteSentence}
          onChangeCombined={props.onChangeCombined}
          onChangeSummaryLevels={props.onChangeSummaryLevels}
          onRegenerateSummary={props.onRegenerateSummary}
          onBackToSetup={() => onStepChange('setup')}
          onAuditFix={props.onAuditFix}
          onApplySentenceAudit={props.onApplySentenceAudit}
        />
      )}
    </div>
  );
}
