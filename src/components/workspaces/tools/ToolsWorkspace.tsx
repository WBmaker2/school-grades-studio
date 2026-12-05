import { useMemo } from 'react';
import type { useToolsActions } from '../../../hooks/useToolsActions';
import { useUiStore } from '../../../stores/useUiStore';
import { useWorkspaceStore } from '../../../stores/useWorkspaceStore';
import { analyzeDuplicates } from '../../../utils/neis';
import { StylePresetBar } from '../../common/StylePresetBar';
import { SubStepSwitch } from '../../common/SubStepSwitch';
import { CumulativeRecordView } from './CumulativeRecordView';
import { SimilarSentenceView } from './SimilarSentenceView';

interface ToolsWorkspaceProps {
  toolsAct: ReturnType<typeof useToolsActions>;
}

export function ToolsWorkspace({ toolsAct }: ToolsWorkspaceProps) {
  const step = useUiStore((s) => s.subStep.tools);
  const setSubStep = useUiStore((s) => s.setSubStep);

  const writingStyle = useWorkspaceStore((s) => s.writingStyle);
  const similarData = useWorkspaceStore((s) => s.similarSentenceData);
  const similarResults = useWorkspaceStore((s) => s.similarSentenceResults);
  const cumulativeData = useWorkspaceStore((s) => s.cumulativeData);
  const cumulativeResults = useWorkspaceStore((s) => s.cumulativeResults);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);

  const setWritingStyle = useWorkspaceStore((s) => s.setWritingStyle);
  const setSimilarData = useWorkspaceStore((s) => s.setSimilarSentenceData);
  const setSimilarResults = useWorkspaceStore((s) => s.setSimilarSentenceResults);
  const setCumulativeData = useWorkspaceStore((s) => s.setCumulativeData);

  const similarDuplicates = useMemo(
    () => analyzeDuplicates(similarResults, (_, idx) => `${idx + 1}번`),
    [similarResults],
  );

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-700/80">
        <div className="workspace-accent-tools">
          <span className="text-[11px] font-bold text-violet-700 dark:text-violet-400 uppercase tracking-wider">
            Sentence Utility Studio
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {step === 'similar' ? '유사 표현 다변화 도구' : '관찰 누가기록 세분화 도구'}
          </h2>
        </div>
        <SubStepSwitch
          tone="violet"
          current={step}
          onChange={(s) => setSubStep((p) => ({ ...p, tools: s }))}
          steps={[
            { id: 'similar', label: '표현 다변화', badge: similarResults.length },
            { id: 'cumulative', label: '누가기록 나누기', badge: cumulativeResults.length },
          ]}
        />
      </div>

      <StylePresetBar style={writingStyle} onChange={setWritingStyle} />

      {step === 'similar' ? (
        <SimilarSentenceView
          data={similarData}
          results={similarResults}
          duplicates={similarDuplicates}
          copiedIds={copiedIds}
          busyAuditId={toolsAct.busyAuditId}
          isGenerating={toolsAct.isGeneratingSimilar}
          onChange={setSimilarData}
          onGenerate={toolsAct.generateSimilar}
          onCopy={toolsAct.handleCopy}
          onExportExcel={() => toolsAct.handleExportExcel('vibehong_유사문장', similarResults, 1500)}
          onExportHwp={() => toolsAct.handleExportHwp('vibehong_유사문장', similarResults, 1500)}
          onAuditFix={toolsAct.handleAuditFix}
          onUpdateText={(id, fixed) =>
            setSimilarResults((prev) => prev.map((x) => (x.id === id ? { ...x, text: fixed } : x)))
          }
        />
      ) : (
        <CumulativeRecordView
          data={cumulativeData}
          results={cumulativeResults}
          copiedIds={copiedIds}
          isGenerating={toolsAct.isGeneratingCumulative}
          onChange={setCumulativeData}
          onGenerate={toolsAct.generateCumulative}
          onCopy={toolsAct.handleCopy}
          onExportExcel={() => toolsAct.handleExportExcel('vibehong_누가기록', cumulativeResults, 1500)}
          onExportHwp={() => toolsAct.handleExportHwp('vibehong_누가기록', cumulativeResults, 1500)}
        />
      )}
    </div>
  );
}

export default ToolsWorkspace;
