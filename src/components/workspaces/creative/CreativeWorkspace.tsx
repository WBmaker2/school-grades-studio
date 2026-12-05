import type { CreativeData, CreativeResultItem, WritingStyleConfig } from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { CreativeResultView } from './CreativeResultView';
import { CreativeSetupView } from './CreativeSetupView';

interface CreativeWorkspaceProps {
  step: 'setup' | 'result';
  onStepChange: (step: 'setup' | 'result') => void;
  writingStyle: WritingStyleConfig;
  onChangeWritingStyle: (next: WritingStyleConfig) => void;
  creativeData: CreativeData;
  creativeResults: CreativeResultItem[];
  tempCreativeResults: CreativeResultItem[];
  creativeDuplicates: Record<string | number, DuplicateInfo>;
  tempCreativeDuplicates: Record<string | number, DuplicateInfo>;
  byteLimit: number;
  transferNumbers: string;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isFixingBatch: boolean;
  remainingToResume: number;
  onChangeData: (next: CreativeData) => void;
  onTransferNumbersChange: (val: string) => void;
  onOpenOfficerModal: () => void;
  onGenerate: () => void;
  onResumeGenerate: () => void;
  onBatchFix: () => void;
  onAddMore: (count: number) => void;
  onMergeToTemp: () => void;
  onClearTemp: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onEditChange: (id: string | number, text: string) => void;
  onToggleEdit: (id: string | number) => void;
  onRegenerate: (id: string | number) => void;
  onDelete: (id: string | number) => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[] },
  ) => void;
  onUpdateCreativeText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportRawExcel: () => void;
  onExportRawHwp: () => void;
  onExportTempExcel: () => void;
  onExportTempHwp: () => void;
}

export function CreativeWorkspace(props: CreativeWorkspaceProps) {
  const { step, onStepChange, creativeData, creativeResults, tempCreativeResults } = props;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div>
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
          onChange={onStepChange}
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

      {step === 'setup' && (
        <StylePresetBar style={props.writingStyle} onChange={props.onChangeWritingStyle} />
      )}

      {step === 'setup' ? (
        <CreativeSetupView
          creativeData={props.creativeData}
          transferNumbers={props.transferNumbers}
          isGenerating={props.isGenerating}
          onChange={props.onChangeData}
          onTransferNumbersChange={props.onTransferNumbersChange}
          onOpenOfficerModal={props.onOpenOfficerModal}
          onGenerate={props.onGenerate}
        />
      ) : (
        <CreativeResultView
          creativeResults={props.creativeResults}
          tempCreativeResults={props.tempCreativeResults}
          creativeDuplicates={props.creativeDuplicates}
          tempCreativeDuplicates={props.tempCreativeDuplicates}
          byteLimit={props.byteLimit}
          copiedIds={props.copiedIds}
          busyAuditId={props.busyAuditId}
          isGenerating={props.isGenerating}
          isFixingBatch={props.isFixingBatch}
          remainingToResume={props.remainingToResume}
          onResumeGenerate={props.onResumeGenerate}
          onBatchFix={props.onBatchFix}
          onAddMore={props.onAddMore}
          onMergeToTemp={props.onMergeToTemp}
          onClearTemp={props.onClearTemp}
          onCopy={props.onCopy}
          onEditChange={props.onEditChange}
          onToggleEdit={props.onToggleEdit}
          onRegenerate={props.onRegenerate}
          onDelete={props.onDelete}
          onAuditFix={props.onAuditFix}
          onUpdateCreativeText={props.onUpdateCreativeText}
          onUpdateTempText={props.onUpdateTempText}
          onExportRawExcel={props.onExportRawExcel}
          onExportRawHwp={props.onExportRawHwp}
          onExportTempExcel={props.onExportTempExcel}
          onExportTempHwp={props.onExportTempHwp}
        />
      )}
    </div>
  );
}
