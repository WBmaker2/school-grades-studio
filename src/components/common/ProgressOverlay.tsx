import { Loader2, Square } from 'lucide-react';
import { AI_CHUNK_SIZE } from '../../data/models';
import type { GenerationProgress } from '../../types/neis';

interface ProgressOverlayProps {
  progress: GenerationProgress;
  onAbort?: () => void;
}

export function ProgressOverlay({ progress, onAbort }: ProgressOverlayProps) {
  if (!progress.active) return null;
  const pct =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:w-[420px] z-[115] bg-slate-900 dark:bg-slate-800 text-white p-4 rounded-2xl shadow-2xl border border-indigo-400/35 animate-fadeIn space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold flex items-center gap-2 min-w-0">
          <Loader2 size={14} className="animate-spin text-indigo-400 flex-shrink-0" />
          <span className="truncate">{progress.label || 'AI 문장 분할 생성 중...'}</span>
        </span>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="font-extrabold text-indigo-300 whitespace-nowrap">
            {progress.current} / {progress.total} ({pct}%)
          </span>
          {onAbort && (
            <button
              type="button"
              onClick={onAbort}
              className="px-2 py-0.5 rounded-lg bg-rose-500/90 hover:bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              title="현재까지 완료된 문장은 유지하고 생성을 중단합니다"
            >
              <Square size={10} fill="currentColor" />
              <span>중단</span>
            </button>
          )}
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 transition-all duration-300"
          style={{ width: `${Math.max(6, pct)}%` }}
        />
      </div>

      {progress.streamPreview ? (
        <p className="text-[11px] text-indigo-200/90 bg-white/5 px-2.5 py-1.5 rounded-lg truncate">
          {progress.streamPreview}
        </p>
      ) : (
        <p className="text-[11px] text-slate-300">
          대량 문장을 {AI_CHUNK_SIZE}건 단위로 분할 요청하며, 중단 시에도 완료된 문장은 보존됩니다.
        </p>
      )}
    </div>
  );
}
