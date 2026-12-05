import { Check, Copy, Download, FileSpreadsheet, Loader2, Sparkles } from 'lucide-react';
import type { CumulativeData, SimpleResultItem } from '../../../types/domain';
import { HighlightedNeisText } from '../../common/HighlightedNeisText';
import { NeisMetaBar } from '../../common/NeisMetaBar';

interface CumulativeRecordViewProps {
  data: CumulativeData;
  results: SimpleResultItem[];
  copiedIds: Record<string, boolean>;
  isGenerating: boolean;
  onChange: (next: CumulativeData) => void;
  onGenerate: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
}

export function CumulativeRecordView({
  data,
  results,
  copiedIds,
  isGenerating,
  onChange,
  onGenerate,
  onCopy,
  onExportExcel,
  onExportHwp,
}: CumulativeRecordViewProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <div className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="cum-input" className="text-sm font-bold text-slate-800 dark:text-slate-100">
            통합 기록 원문
          </label>
          <textarea
            id="cum-input"
            className="surface-input w-full h-44 p-4 border rounded-2xl resize-none text-sm leading-relaxed"
            placeholder="예: 4월 과학 시간에 모둠원들과 함께 화산 분출 실험을 하며 역할을 나누고 실험 결과를 깔끔하게 정리해 발표함..."
            value={data.inputRecords}
            onChange={(e) => onChange({ ...data, inputRecords: e.target.value })}
          />
        </div>
        <div className="surface-subtle p-4 rounded-2xl border space-y-2">
          <div className="flex justify-between items-center">
            <label htmlFor="cum-count" className="text-sm font-bold text-slate-800 dark:text-slate-100">
              최소 분리 문장 수
            </label>
            <span className="text-xs font-extrabold text-violet-700 dark:text-violet-200 bg-violet-100 dark:bg-violet-950/70 px-2.5 py-0.5 rounded-lg">
              {data.countPerSentence}개
            </span>
          </div>
          <input
            id="cum-count"
            type="range"
            min={1}
            max={5}
            value={data.countPerSentence}
            onChange={(e) =>
              onChange({ ...data, countPerSentence: parseInt(e.target.value, 10) })
            }
            className="w-full h-1.5 rounded-lg accent-violet-600 cursor-pointer"
          />
        </div>
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating}
          className="w-full bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white px-8 py-3.5 rounded-2xl font-bold shadow-lg shadow-violet-500/25 flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer text-sm"
        >
          {isGenerating ? <Loader2 className="animate-spin" size={19} /> : <Sparkles size={18} />}
          <span>세부 누가기록으로 나누기</span>
        </button>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-center pb-2.5 border-b border-slate-200/80 dark:border-slate-700/80">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">분리된 관찰 기록</h3>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onExportExcel}
              className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <FileSpreadsheet size={14} />
              <span>엑셀(.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onExportHwp}
              className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-xl border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download size={14} />
              <span>한글(.hwpx)</span>
            </button>
          </div>
        </div>

        <div className="surface-subtle space-y-2.5 max-h-[380px] overflow-y-auto pr-1 p-4 rounded-2xl border">
          {results.length === 0 && !isGenerating ? (
            <p className="text-center text-slate-400 py-14 text-sm">
              생성 버튼을 눌러 관찰 기록으로 분해하세요.
            </p>
          ) : (
            results.map((r, index) => {
              const copyKey = `cum_${r.id}`;
              const isCopied = Boolean(copiedIds[copyKey]);
              return (
                <div key={r.id} className="surface-card p-3 rounded-xl shadow-xs border">
                  <div className="flex items-start gap-2.5">
                    <span className="text-xs font-bold text-violet-600 dark:text-violet-400 mt-0.5 flex-shrink-0">
                      {index + 1}.
                    </span>
                    <HighlightedNeisText
                      text={r.text}
                      className="flex-grow text-sm leading-6 text-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => onCopy(r.text, copyKey)}
                      className={`p-1.5 rounded-lg cursor-pointer ${
                        isCopied
                          ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                          : 'text-slate-400 hover:text-violet-600'
                      }`}
                      title="복사"
                    >
                      {isCopied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                  <NeisMetaBar text={r.text} byteLimit={1500} />
                </div>
              );
            })
          )}
        </div>

        {results.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onCopy(results.map((r) => r.text).join('\n'), 'cum_all')}
              className="bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-indigo-600 dark:hover:bg-indigo-500 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedIds['cum_all'] ? <Check size={14} /> : <Copy size={14} />}
              <span>전체 결과 복사</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
