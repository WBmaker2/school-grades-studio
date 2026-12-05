import { Activity, ShieldCheck } from 'lucide-react';
import type { SessionStats } from '../../types/neis';

interface StudioFooterProps {
  selectedModel: string;
  lastSavedAt: string;
  sessionStats: SessionStats;
}

export function StudioFooter({ selectedModel, lastSavedAt, sessionStats }: StudioFooterProps) {
  const modelUsageEntries = Object.entries(sessionStats.byModel);

  return (
    <footer className="mt-8 pt-4 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-col lg:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <ShieldCheck size={15} className="text-indigo-500 flex-shrink-0" />
        <span>
          작성 중인 기록은 브라우저에 실시간 보관되며, 나이스 바이트·기재 유의 표현·문장 중복 여부를 자동으로 점검합니다.
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 whitespace-nowrap font-semibold text-slate-400 dark:text-slate-400">
        {sessionStats.totalCalls > 0 && (
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]"
            title={modelUsageEntries.map(([m, c]) => `${m}: ${c}회`).join(' / ')}
          >
            <Activity size={11} className="text-indigo-500" />
            <span>
              세션 호출 {sessionStats.totalCalls}회
              {sessionStats.fallbackCount > 0 ? ` (대체 ${sessionStats.fallbackCount}회)` : ''}
            </span>
          </span>
        )}
        {lastSavedAt && <span>저장 {lastSavedAt}</span>}
        <span>·</span>
        <span>{selectedModel}</span>
      </div>
    </footer>
  );
}
