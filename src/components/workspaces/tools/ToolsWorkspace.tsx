import type {
  CumulativeData,
  SimilarSentenceData,
  SimpleResultItem,
  WritingStyleConfig,
} from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { CumulativeRecordView } from './CumulativeRecordView';
import { SimilarSentenceView } from './SimilarSentenceView';

interface ToolsWorkspaceProps {
  step: 'similar' | 'cumulative';
  onStepChange: (step: 'similar' | 'cumulative') => void;
  writingStyle: WritingStyleConfig;
  onChangeWritingStyle: (next: WritingStyleConfig) => void;
  similarData: SimilarSentenceData;
  similarResults: SimpleResultItem[];
  similarDuplicates: Record<string | number, DuplicateInfo>;
  cumulativeData: CumulativeData;
  cumulativeResults: SimpleResultItem[];
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGeneratingSimilar: boolean;
  isGeneratingCumulative: boolean;
  onChangeSimilar: (next: SimilarSentenceData) => void;
  onGenerateSimilar: () => void;
  onExportSimilarExcel: () => void;
  onExportSimilarHwp: () => void;
  onUpdateSimilarText: (id: string, fixed: string) => void;
  onChangeCumulative: (next: CumulativeData) => void;
  onGenerateCumulative: () => void;
  onExportCumulativeExcel: () => void;
  onExportCumulativeHwp: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[] },
  ) => void;
}

export function ToolsWorkspace(props: ToolsWorkspaceProps) {
  const { step, onStepChange, similarResults, cumulativeResults } = props;

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div>
          <span className="text-[11px] font-bold text-violet-600 dark:text-violet-400 uppercase tracking-wider">
            Sentence Utility Studio
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'similar' ? '유사 표현 다변화 도구' : '관찰 누가기록 세분화 도구'}
          </h2>
        </div>
        <SubStepSwitch
          tone="violet"
          current={step}
          onChange={onStepChange}
          steps={[
            { id: 'similar', label: '표현 다변화', badge: similarResults.length },
            { id: 'cumulative', label: '누가기록 나누기', badge: cumulativeResults.length },
          ]}
        />
      </div>

      <StylePresetBar style={props.writingStyle} onChange={props.onChangeWritingStyle} />

      {step === 'similar' ? (
        <SimilarSentenceView
          data={props.similarData}
          results={props.similarResults}
          duplicates={props.similarDuplicates}
          copiedIds={props.copiedIds}
          busyAuditId={props.busyAuditId}
          isGenerating={props.isGeneratingSimilar}
          onChange={props.onChangeSimilar}
          onGenerate={props.onGenerateSimilar}
          onCopy={props.onCopy}
          onExportExcel={props.onExportSimilarExcel}
          onExportHwp={props.onExportSimilarHwp}
          onAuditFix={props.onAuditFix}
          onUpdateText={props.onUpdateSimilarText}
        />
      ) : (
        <CumulativeRecordView
          data={props.cumulativeData}
          results={props.cumulativeResults}
          copiedIds={props.copiedIds}
          isGenerating={props.isGeneratingCumulative}
          onChange={props.onChangeCumulative}
          onGenerate={props.onGenerateCumulative}
          onCopy={props.onCopy}
          onExportExcel={props.onExportCumulativeExcel}
          onExportHwp={props.onExportCumulativeHwp}
        />
      )}
    </div>
  );
}
