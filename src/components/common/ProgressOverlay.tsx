import { Clock, Loader2, Square } from 'lucide-react';
import { AI_CHUNK_SIZE } from '../../data/models';
import type { RateLimitWaitReason } from '../../services/rateLimiter';
import type { GenerationProgress } from '../../types/neis';

interface ProgressOverlayProps {
  progress: GenerationProgress;
  rateLimitNotice?: { secondsLeft: number; reason: RateLimitWaitReason } | null;
  onAbort?: () => void;
}

export function ProgressOverlay({ progress, rateLimitNotice, onAbort }: ProgressOverlayProps) {
  if (!progress.active && !rateLimitNotice) return null;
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
          <span className="truncate">{progress.label || 'AI 요청 처리 중...'}</span>
        </span>
        <div className="flex items-center gap-2 flex-shrink-0">
          {progress.total > 0 && (
            <span className="font-extrabold text-indigo-300 whitespace-nowrap tabular-nums">
              {progress.current} / {progress.total} ({pct}%)
            </span>
          )}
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

      {progress.total > 0 && (
        <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-sky-400 transition-all duration-300"
            style={{ width: `${Math.max(6, pct)}%` }}
          />
        </div>
      )}

      {rateLimitNotice && rateLimitNotice.secondsLeft > 0 ? (
        <p className="text-[11px] text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-semibold tabular-nums">
          <Clock size={12} className="flex-shrink-0 text-amber-300" />
          <span>
            {rateLimitNotice.reason === 'cooldown'
              ? `429 한도 초과 쿨다운 대기 중 · ${rateLimitNotice.secondsLeft}초 후 자동 재시도`
              : `무료 API 분당 한도(RPM 15) 보호 대기 중 · ${rateLimitNotice.secondsLeft}초 후 자동 재개`}
          </span>
        </p>
      ) : progress.streamPreview ? (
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
