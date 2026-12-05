import { useMemo, useState } from 'react';
import { GitCompareArrows, RotateCcw } from 'lucide-react';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import { computeWordDiff } from '../../utils/textDiff';

interface SentenceDiffBarProps {
  historyKey: string;
  currentText: string;
  onRestore: (previousText: string) => void;
}

export function SentenceDiffBar({ historyKey, currentText, onRestore }: SentenceDiffBarProps) {
  const history = useWorkspaceStore((s) => s.sentenceHistory[historyKey]);
  const popSentenceHistory = useWorkspaceStore((s) => s.popSentenceHistory);
  const [showDiff, setShowDiff] = useState(false);

  const latest = history && history.length > 0 ? history[history.length - 1] : null;
  const diffChunks = useMemo(() => {
    if (!showDiff || !latest) return [];
    return computeWordDiff(latest.previous, currentText);
  }, [showDiff, latest, currentText]);

  if (!latest) return null;

  const handleUndo = () => {
    const prev = popSentenceHistory(historyKey);
    if (prev !== null) {
      onRestore(prev);
      setShowDiff(false);
    }
  };

  return (
    <div className="mt-1.5 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={handleUndo}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 cursor-pointer"
          title={`직전 문장으로 되돌리기 (이력 ${history.length}단계)`}
        >
          <RotateCcw size={11} />
          <span>되돌리기 ({history.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setShowDiff((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border cursor-pointer transition-colors ${
            showDiff
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
          }`}
        >
          <GitCompareArrows size={11} />
          <span>{showDiff ? '비교 닫기' : '변경 비교'}</span>
        </button>
        {latest.reason && (
          <span className="text-[10px] text-slate-400 dark:text-slate-400">
            최근 변경: {latest.reason}
          </span>
        )}
      </div>

      {showDiff && diffChunks.length > 0 && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed">
          {diffChunks.map((chunk, idx) => {
            if (chunk.type === 'del') {
              return (
                <del
                  key={idx}
                  className="bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 px-1 rounded mx-0.5 no-underline line-through"
                >
                  {chunk.value}
                </del>
              );
            }
            if (chunk.type === 'add') {
              return (
                <ins
                  key={idx}
                  className="bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 px-1 rounded mx-0.5 no-underline font-semibold"
                >
                  {chunk.value}
                </ins>
              );
            }
            return <span key={idx}> {chunk.value} </span>;
          })}
        </div>
      )}
    </div>
  );
}
