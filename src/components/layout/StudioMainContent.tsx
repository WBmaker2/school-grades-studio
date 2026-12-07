import { lazy, Suspense } from 'react';
import type { useToolsActions } from '../../hooks/useToolsActions';
import type { GeminiRequestConfig } from '../../services/geminiClient';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { SessionStats } from '../../types/neis';
import { StudioFooter } from './StudioFooter';

const SubjectWorkspace = lazy(() => import('../workspaces/subject/SubjectWorkspace'));
const BehaviorWorkspace = lazy(() => import('../workspaces/behavior/BehaviorWorkspace'));
const CreativeWorkspace = lazy(() => import('../workspaces/creative/CreativeWorkspace'));
const ToolsWorkspace = lazy(() => import('../workspaces/tools/ToolsWorkspace'));
const SummaryAuditWorkspace = lazy(() => import('../workspaces/audit/SummaryAuditWorkspace'));

function WorkspaceSkeleton() {
  return (
    <div className="space-y-4 py-6 animate-pulse" aria-busy="true">
      <div className="h-7 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-24 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
      <div className="h-44 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
    </div>
  );
}

interface StudioMainContentProps {
  config: GeminiRequestConfig;
  toolsAct: ReturnType<typeof useToolsActions>;
  sessionStats: SessionStats;
}

export function StudioMainContent({ config, toolsAct, sessionStats }: StudioMainContentProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const selectedModel = useWorkspaceStore((s) => s.selectedModel);
  const lastSavedAt = useWorkspaceStore((s) => s.lastSavedAt);
  const workspace = useUiStore((s) => s.workspace);

  if (!gradeLevel) return null;

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-5 py-4 sm:py-6">
      <div className="studio-card studio-workspace-container rounded-2xl min-h-[600px] p-4 sm:p-6 lg:p-7">
        <Suspense fallback={<WorkspaceSkeleton />}>
          {workspace === 'subject' && <SubjectWorkspace config={config} toolsAct={toolsAct} />}
          {workspace === 'behavior' && <BehaviorWorkspace config={config} toolsAct={toolsAct} />}
          {workspace === 'creative' && <CreativeWorkspace config={config} toolsAct={toolsAct} />}
          {workspace === 'tools' && <ToolsWorkspace toolsAct={toolsAct} />}
          {workspace === 'audit' && <SummaryAuditWorkspace config={config} />}
        </Suspense>

        <StudioFooter
          selectedModel={selectedModel}
          lastSavedAt={lastSavedAt}
          sessionStats={sessionStats}
        />
      </div>
    </main>
  );
}
