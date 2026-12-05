import type {
  EvalItem,
  GradeLevel,
  LevelDef,
  LevelMode,
  SubjectData,
  SubjectResultItem,
  WritingStyleConfig,
} from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { SubjectResultView } from './SubjectResultView';
import { SubjectSetupView } from './SubjectSetupView';

interface SubjectWorkspaceProps {
  step: 'setup' | 'result';
  onStepChange: (step: 'setup' | 'result') => void;
  gradeLevel: GradeLevel;
  writingStyle: WritingStyleConfig;
  onChangeWritingStyle: (next: WritingStyleConfig) => void;
  subjectData: SubjectData;
  subjectResults: SubjectResultItem[];
  tempSubjectResults: SubjectResultItem[];
  subjectDuplicates: Record<string | number, DuplicateInfo>;
  tempSubjectDuplicates: Record<string | number, DuplicateInfo>;
  levelMode: LevelMode;
  levelNames: Record<string, string>;
  levelDef: LevelDef;
  levelDuplicated: boolean;
  randomPick: number;
  transferNumbers: string;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  isFixingBatch: boolean;
  canResume: boolean;
  isParsingFile: boolean;
  onLevelModeChange: (mode: LevelMode) => void;
  onLevelNameChange: (id: string, value: string) => void;
  onUpdateItem: (id: string, patch: Partial<EvalItem>) => void;
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  onUploadFile: (file: File, itemId: string) => void;
  onRandomPickChange: (count: number) => void;
  onTransferNumbersChange: (val: string) => void;
  onGenerate: () => void;
  onResumeGenerate: () => void;
  onBatchFix: () => void;
  onAddMore: (count: number) => void;
  onResetCopied: () => void;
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
  onUpdateSubjectText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
}

export function SubjectWorkspace(props: SubjectWorkspaceProps) {
  const { step, onStepChange, subjectResults, tempSubjectResults } = props;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div>
          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
            Subject Assessment
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'setup' ? '교과평가 기준 입력' : '교과평가 작성 결과 · 점검'}
          </h2>
        </div>
        <SubStepSwitch
          tone="indigo"
          current={step}
          onChange={onStepChange}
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

      {step === 'setup' && (
        <StylePresetBar style={props.writingStyle} onChange={props.onChangeWritingStyle} />
      )}

      {step === 'setup' ? (
        <SubjectSetupView
          gradeLevel={props.gradeLevel}
          subjectData={props.subjectData}
          levelMode={props.levelMode}
          levelNames={props.levelNames}
          levelDef={props.levelDef}
          levelDuplicated={props.levelDuplicated}
          randomPick={props.randomPick}
          transferNumbers={props.transferNumbers}
          isGenerating={props.isGenerating}
          isParsingFile={props.isParsingFile}
          onLevelModeChange={props.onLevelModeChange}
          onLevelNameChange={props.onLevelNameChange}
          onUpdateItem={props.onUpdateItem}
          onAddItem={props.onAddItem}
          onRemoveItem={props.onRemoveItem}
          onUploadFile={props.onUploadFile}
          onRandomPickChange={props.onRandomPickChange}
          onTransferNumbersChange={props.onTransferNumbersChange}
          onGenerate={props.onGenerate}
        />
      ) : (
        <SubjectResultView
          subjectResults={props.subjectResults}
          tempSubjectResults={props.tempSubjectResults}
          subjectDuplicates={props.subjectDuplicates}
          tempSubjectDuplicates={props.tempSubjectDuplicates}
          copiedIds={props.copiedIds}
          busyAuditId={props.busyAuditId}
          isGenerating={props.isGenerating}
          isFixingBatch={props.isFixingBatch}
          canResume={props.canResume}
          onResumeGenerate={props.onResumeGenerate}
          onBatchFix={props.onBatchFix}
          onAddMore={props.onAddMore}
          onResetCopied={props.onResetCopied}
          onMergeToTemp={props.onMergeToTemp}
          onClearTemp={props.onClearTemp}
          onCopy={props.onCopy}
          onEditChange={props.onEditChange}
          onToggleEdit={props.onToggleEdit}
          onRegenerate={props.onRegenerate}
          onDelete={props.onDelete}
          onAuditFix={props.onAuditFix}
          onUpdateSubjectText={props.onUpdateSubjectText}
          onUpdateTempText={props.onUpdateTempText}
          onExportExcel={props.onExportExcel}
          onExportHwp={props.onExportHwp}
        />
      )}
    </div>
  );
}
