import { useState } from 'react';
import { Check, Copy, Edit3, Loader2, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import type { GradeLevel, OfficerResultItem } from '../../types/domain';
import type { ToastMessage } from '../../types/neis';
import type { GeminiRequestConfig } from '../../services/geminiClient';
import { generateOfficerBatch, regenerateOfficerSingle } from '../../services/creativeGenerator';
import { ModalDialog } from '../common/ModalDialog';

interface OfficerEvalModalProps {
  open: boolean;
  onClose: () => void;
  config: GeminiRequestConfig;
  gradeLevel: GradeLevel;
  copiedIds: Record<string, boolean>;
  onCopy: (text: string, trackId: string) => void;
  onNotify: (msg: ToastMessage) => void;
}

export function OfficerEvalModal({
  open,
  onClose,
  config,
  gradeLevel,
  copiedIds,
  onCopy,
  onNotify,
}: OfficerEvalModalProps) {
  const [semester, setSemester] = useState<'1학기' | '2학기'>('1학기');
  const [results, setResults] = useState<OfficerResultItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const list = await generateOfficerBatch(config, gradeLevel, semester);
      setResults(list);
      onNotify({ type: 'success', message: '회장 4개, 부회장 8개 평어가 생성되었습니다.' });
    } catch (err) {
      onNotify({
        type: 'error',
        message: err instanceof Error ? err.message : '임원평어 생성 중 오류가 발생했습니다.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerate = async (item: OfficerResultItem) => {
    setResults((prev) => prev.map((i) => (i.id === item.id ? { ...i, isRegenerating: true } : i)));
    try {
      const text = await regenerateOfficerSingle(config, gradeLevel, semester, item.position);
      setResults((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, text, isRegenerating: false } : i)),
      );
    } catch (err) {
      setResults((prev) => prev.map((i) => (i.id === item.id ? { ...i, isRegenerating: false } : i)));
      onNotify({
        type: 'error',
        message: err instanceof Error ? err.message : '다시 생성 중 오류가 발생했습니다.',
      });
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} titleId="officer-modal-title" maxWidthClass="max-w-2xl">
      <div className="space-y-5">
        <div className="flex justify-between items-center">
          <div>
            <span className="text-[11px] font-bold text-violet-600 dark:text-violet-400 uppercase tracking-wider">
              Class Officer
            </span>
            <h1 id="officer-modal-title" className="text-xl font-extrabold text-slate-900 dark:text-white">
              학급 임원평어 작성
            </h1>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="모달 닫기"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-2 bg-violet-50/70 dark:bg-violet-950/40 p-4 rounded-2xl border border-violet-200/80 dark:border-violet-800/70">
          <label htmlFor="officer-semester" className="text-xs font-bold text-violet-900 dark:text-violet-200">
            학기 선택
          </label>
          <select
            id="officer-semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value as '1학기' | '2학기')}
            className="surface-input w-full p-2.5 border rounded-xl font-semibold text-sm cursor-pointer"
          >
            <option value="1학기">1학기</option>
            <option value="2학기">2학기</option>
          </select>
          <p className="text-xs text-violet-700 dark:text-violet-300">
            학기를 선택하면 회장 4개, 부회장 8개 평어가 한 번에 생성됩니다.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="w-full bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white px-6 py-3 rounded-2xl font-bold shadow-md flex justify-center items-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {isGenerating ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={17} />}
          <span>회장 4개 · 부회장 8개 생성</span>
        </button>

        {results.length > 0 && (
          <div className="space-y-4 max-h-[45dvh] overflow-y-auto pr-1">
            {(['회장', '부회장'] as const).map((pos) => {
              const items = results.filter((i) => i.position === pos);
              if (items.length === 0) return null;
              return (
                <div key={pos} className="space-y-2.5">
                  <h2 className="font-bold text-violet-800 dark:text-violet-300 text-xs sticky top-0 bg-[var(--bg-card)] py-1">
                    {pos} 평어 ({items.length}개)
                  </h2>
                  {items.map((item, index) => {
                    const copyKey = `officer_${item.id}`;
                    const isCopied = Boolean(copiedIds[copyKey]);
                    return (
                      <div key={item.id} className="surface-subtle p-3.5 rounded-xl border">
                        {item.isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              value={item.text}
                              onChange={(e) =>
                                setResults((prev) =>
                                  prev.map((i) => (i.id === item.id ? { ...i, text: e.target.value } : i)),
                                )
                              }
                              className="surface-input w-full p-2.5 border rounded-xl text-sm"
                              rows={3}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setResults((prev) =>
                                  prev.map((i) => (i.id === item.id ? { ...i, isEditing: false } : i)),
                                )
                              }
                              className="px-3 py-1.5 bg-emerald-600 text-white text-xs rounded-lg font-bold hover:bg-emerald-700 cursor-pointer"
                            >
                              저장
                            </button>
                          </div>
                        ) : (
                          <div className="flex justify-between items-start gap-2">
                            <div className="flex-grow">
                              <span className="text-[11px] bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 px-2 py-0.5 rounded-md font-bold inline-block mb-1">
                                {pos} {index + 1}
                              </span>
                              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                {item.isRegenerating ? '다시 생성 중...' : item.text}
                              </p>
                            </div>
                            <div className="flex gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => handleRegenerate(item)}
                                disabled={item.isRegenerating}
                                className="p-1.5 text-slate-400 hover:text-violet-600 rounded-lg cursor-pointer disabled:opacity-50"
                                title="다시 만들기"
                              >
                                {item.isRegenerating ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <RefreshCw size={14} />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setResults((prev) =>
                                    prev.map((i) =>
                                      i.id === item.id ? { ...i, isEditing: !i.isEditing } : i,
                                    ),
                                  )
                                }
                                className="p-1.5 text-slate-400 hover:text-sky-600 rounded-lg cursor-pointer"
                                title="수정"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onCopy(item.text, copyKey)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  isCopied
                                    ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                    : 'text-slate-400 hover:text-amber-600'
                                }`}
                                title="복사"
                              >
                                {isCopied ? <Check size={14} /> : <Copy size={14} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setResults((prev) => prev.filter((i) => i.id !== item.id))}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                title="삭제"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
