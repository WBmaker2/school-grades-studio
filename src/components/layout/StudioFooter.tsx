import { Activity, History, ShieldCheck } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import type { SessionStats } from '../../types/neis';

interface StudioFooterProps {
  selectedModel: string;
  lastSavedAt: string;
  sessionStats: SessionStats;
}

export function StudioFooter({ selectedModel, lastSavedAt, sessionStats }: StudioFooterProps) {
  const setShowChangelogModal = useUiStore((s) => s.setShowChangelogModal);
  const dailyPct = Math.min(100, Math.round((sessionStats.dailyCalls / sessionStats.dailyLimit) * 100));
  const quotaTone =
    dailyPct >= 95
      ? 'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-200 dark:bg-rose-950/60 dark:border-rose-800'
      : dailyPct >= 80
        ? 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-200 dark:bg-amber-950/60 dark:border-amber-800'
        : 'text-slate-600 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-800 dark:border-slate-700';

  return (
    <footer className="mt-8 pt-4 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-col lg:flex-row items-center justify-between gap-2.5 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <ShieldCheck size={15} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
        <span>
          작성 중인 기록은 브라우저 IndexedDB에 자동 보관되며, 나이스 바이트·기재 유의 표현·품질 코칭을 로컬에서 즉시 점검합니다.
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 whitespace-nowrap font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] ${quotaTone}`}
          title={`${sessionStats.dailyDate} 기준 무료 일일 한도(${sessionStats.dailyLimit}회) 중 ${sessionStats.dailyCalls}회 사용`}
        >
          <Activity size={11} />
          <span>
            오늘 {sessionStats.dailyCalls}/{sessionStats.dailyLimit}회
          </span>
          <span className="w-10 h-1.5 rounded-full bg-slate-300/70 dark:bg-slate-700 overflow-hidden">
            <span
              className={`block h-full ${
                dailyPct >= 95 ? 'bg-rose-500' : dailyPct >= 80 ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${Math.max(dailyPct > 0 ? 4 : 0, dailyPct)}%` }}
            />
          </span>
        </span>
        {lastSavedAt && <span>저장 {lastSavedAt}</span>}
        <span>·</span>
        <span>{selectedModel}</span>
        <span>·</span>
        <button
          type="button"
          onClick={() => setShowChangelogModal(true)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer"
        >
          <History size={11} />
          <span>업데이트 내역</span>
        </button>
      </div>
    </footer>
  );
}
