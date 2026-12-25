import { Check, Copy, Download, FileSpreadsheet, Loader2, Zap } from 'lucide-react';
import type { SimilarSentenceData, SimpleResultItem } from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';

interface SimilarSentenceViewProps {
  data: SimilarSentenceData;
  results: SimpleResultItem[];
  duplicates: Record<string | number, DuplicateInfo>;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  onChange: (next: SimilarSentenceData) => void;
  onGenerate: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[] },
  ) => void;
  onUpdateText: (id: string, fixed: string) => void;
}

export function SimilarSentenceView({
  data,
  results,
  duplicates,
  copiedIds,
  busyAuditId,
  isGenerating,
  onChange,
  onGenerate,
  onCopy,
  onExportExcel,
  onExportHwp,
  onAuditFix,
  onUpdateText,
}: SimilarSentenceViewProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <div className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="similar-input" className="text-sm font-bold text-slate-800 dark:text-slate-100">
            기준이 될 문장
          </label>
          <textarea
            id="similar-input"
            className="surface-input w-full h-36 p-4 border rounded-2xl resize-none text-sm leading-relaxed"
            placeholder="표현을 다양하게 바꾸고 싶은 생활기록부 문장을 입력하세요."
            value={data.inputSentence}
            onChange={(e) => onChange({ ...data, inputSentence: e.target.value })}
          />
        </div>
        <div className="surface-subtle p-4 rounded-2xl border space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="similar-count" className="text-sm font-bold text-slate-800 dark:text-slate-100">
              만들 문장 수
            </label>
            <span className="text-xs font-extrabold text-violet-700 dark:text-violet-200 bg-violet-100 dark:bg-violet-950/70 px-2.5 py-0.5 rounded-lg tabular-nums">
              {data.count}개
            </span>
          </div>
          <input
            id="similar-count"
            type="range"
            min={1}
            max={50}
            value={data.count}
            onChange={(e) => onChange({ ...data, count: parseInt(e.target.value, 10) })}
            className="w-full h-1.5 rounded-lg accent-violet-600 cursor-pointer"
          />
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="w-full bg-violet-600 hover:bg-violet-700 dark:bg-violet-600 dark:hover:bg-violet-500 text-white px-8 py-3.5 rounded-2xl font-bold shadow-sm flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer text-sm transition-colors"
        >
          {isGenerating ? <Loader2 className="animate-spin" size={19} /> : <Zap size={18} />}
          <span>다양한 표현으로 바꾸기</span>
        </button>
      </div>

      <div className="surface-subtle space-y-3 max-h-[480px] overflow-y-auto pr-1 p-5 rounded-2xl border">
        <div className="flex flex-wrap justify-between items-center gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-700/80">
          <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
            바뀐 표현 목록 ({results.length}개)
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportExcel}
              disabled={results.length === 0}
              className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <FileSpreadsheet size={14} />
              <span>엑셀(.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onExportHwp}
              disabled={results.length === 0}
              className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download size={14} />
              <span>한글(.hwpx)</span>
            </button>
          </div>
        </div>

        {results.length === 0 && !isGenerating && (
          <p className="text-center text-slate-400 py-14 text-sm">변환 결과가 여기에 표시됩니다.</p>
        )}

        {results.map((r, i) => {
          const copyKey = `sim_${r.id}`;
          const isCopied = Boolean(copiedIds[copyKey]);
          return (
            <div key={r.id} className="surface-card p-3 rounded-xl shadow-xs border">
              <div className="flex items-start gap-2.5">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {i + 1}.
                </span>
                <HighlightedNeisText
                  text={r.text}
                  className="flex-grow text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                />
                <button
                  type="button"
                  onClick={() => onCopy(r.text, copyKey)}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    isCopied
                      ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                      : 'text-slate-400 hover:text-amber-600'
                  }`}
                  title="복사"
                >
                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <NeisMetaBar
                text={r.text}
                byteLimit={1500}
                dupInfo={duplicates[r.id]}
                isBusy={busyAuditId === `sim_${r.id}`}
                onSanitize={(warns) =>
                  onAuditFix(
                    `sim_${r.id}`,
                    r.text,
                    'sanitize',
                    (fixed) => onUpdateText(r.id, fixed),
                    { warnings: warns },
                  )
                }
                onRewriteDup={() =>
                  onAuditFix(`sim_${r.id}`, r.text, 'dedup', (fixed) => onUpdateText(r.id, fixed))
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
