import { Loader2 } from 'lucide-react';
import { AI_CHUNK_SIZE } from '../../data/models';
import type { GenerationProgress } from '../../types/neis';

interface ProgressOverlayProps {
  progress: GenerationProgress;
}

export function ProgressOverlay({ progress }: ProgressOverlayProps) {
  if (!progress.active) return null;
  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:w-96 z-[115] bg-slate-900 dark:bg-slate-800 text-white p-4 rounded-2xl shadow-2xl border border-indigo-400/35 animate-fadeIn space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold flex items-center gap-2 min-w-0">
          <Loader2 size={14} className="animate-spin text-indigo-400 flex-shrink-0" />
          <span className="truncate">{progress.label || 'AI 문장 분할 생성 중...'}</span>
        </span>
        <span className="font-extrabold text-indigo-300 whitespace-nowrap">
          {progress.current} / {progress.total} ({pct}%)
        </span>
      </div>
      <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 transition-all duration-300"
          style={{ width: `${Math.max(6, pct)}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-300">
        대량 문장을 {AI_CHUNK_SIZE}건 단위로 자동 분할 요청하여 JSON 오류 없이 안정적으로 생성합니다.
      </p>
    </div>
  );
}
