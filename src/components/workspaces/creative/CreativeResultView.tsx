import { useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  PlusCircle,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import type { CreativeResultItem } from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { QuickCopyList } from '../../common/QuickCopyList';

interface CreativeResultViewProps {
  creativeResults: CreativeResultItem[];
  tempCreativeResults: CreativeResultItem[];
  creativeDuplicates: Record<string | number, DuplicateInfo>;
  tempCreativeDuplicates: Record<string | number, DuplicateInfo>;
  byteLimit: number;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  onAddMore: (count: number) => void;
  onMergeToTemp: () => void;
  onClearTemp: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onEditChange: (id: string | number, text: string) => void;
  onToggleEdit: (id: string | number) => void;
  onRegenerate: (id: string | number) => void;
  onDelete: (id: string | number) => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[] },
  ) => void;
  onUpdateCreativeText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportRawExcel: () => void;
  onExportRawHwp: () => void;
  onExportTempExcel: () => void;
  onExportTempHwp: () => void;
}

export function CreativeResultView({
  creativeResults,
  tempCreativeResults,
  creativeDuplicates,
  tempCreativeDuplicates,
  byteLimit,
  copiedIds,
  busyAuditId,
  isGenerating,
  onAddMore,
  onMergeToTemp,
  onClearTemp,
  onCopy,
  onEditChange,
  onToggleEdit,
  onRegenerate,
  onDelete,
  onAuditFix,
  onUpdateCreativeText,
  onUpdateTempText,
  onExportRawExcel,
  onExportRawHwp,
  onExportTempExcel,
  onExportTempHwp,
}: CreativeResultViewProps) {
  const [additionalCount, setAdditionalCount] = useState(1);
  const [quickCopyMode, setQuickCopyMode] = useState(false);

  const dupCount = Object.keys(creativeDuplicates).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="surface-subtle flex items-center gap-2 px-3 py-1.5 rounded-xl border">
            <input
              type="number"
              min={1}
              max={10}
              value={additionalCount}
              onChange={(e) => setAdditionalCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="surface-input w-12 text-center border rounded-lg text-xs font-bold p-1"
            />
            <span className="text-xs text-slate-600 dark:text-slate-300 font-semibold">개 추가</span>
            <button
              type="button"
              onClick={() => onAddMore(additionalCount)}
              disabled={isGenerating}
              className="p-1 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-lg cursor-pointer"
              title="추가 생성"
            >
              {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <PlusCircle size={18} />}
            </button>
          </div>
          {dupCount > 0 && (
            <span className="text-xs font-bold px-2.5 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-200 border border-orange-200 dark:border-orange-800">
              중복 주의 {dupCount}건 감지
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportRawExcel}
            className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 cursor-pointer"
          >
            <FileSpreadsheet size={15} />
            <span>엑셀(.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onExportRawHwp}
            className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 cursor-pointer"
          >
            <Download size={15} />
            <span>HWP 저장</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 좌측: 방금 생성된 결과 */}
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">1. 생성된 활동 기록</h3>
            <button
              type="button"
              onClick={onMergeToTemp}
              className="bg-rose-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs hover:bg-rose-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownCircle size={15} />
              <span>통합 보관함으로 합치기</span>
            </button>
          </div>
          <div className="surface-subtle space-y-3 max-h-[560px] overflow-y-auto pr-1 p-3.5 rounded-2xl border">
            {creativeResults.length > 0 ? (
              creativeResults.map((r, idx) => {
                const copyKey = `cre_${r.id}`;
                const isCopied = Boolean(copiedIds[copyKey]);
                return (
                  <div key={r.id} className="surface-card p-3.5 rounded-xl border shadow-xs">
                    {r.isBlank ? (
                      <p className="text-xs font-semibold text-slate-400">전학생 · 빈칸</p>
                    ) : r.isEditing ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          className="surface-input w-full p-2.5 border rounded-xl text-sm"
                          value={r.text}
                          onChange={(e) => onEditChange(r.id, e.target.value)}
                          rows={4}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => onToggleEdit(r.id)}
                            className="text-xs bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-bold hover:bg-emerald-700 flex items-center gap-1 cursor-pointer"
                          >
                            <Save size={12} />
                            <span>저장</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-[11px] bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-200 px-2.5 py-0.5 rounded-full font-bold">
                            {r.studentNo ?? idx + 1}번
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => onCopy(r.text, copyKey)}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                isCopied
                                  ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                  : 'text-slate-400 hover:text-rose-600'
                              }`}
                              title="복사"
                            >
                              {isCopied ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRegenerate(r.id)}
                              disabled={r.isLoading}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="재생성"
                            >
                              {r.isLoading ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <RefreshCw size={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleEdit(r.id)}
                              className="p-1.5 text-slate-400 hover:text-sky-600 rounded-lg cursor-pointer"
                              title="수정"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(r.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                              title="삭제"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                          {r.text}
                        </p>
                        <NeisMetaBar
                          text={r.text}
                          byteLimit={byteLimit}
                          dupInfo={creativeDuplicates[r.id]}
                          isBusy={busyAuditId === `cre_${r.id}`}
                          onShorten={() =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'shorten',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { byteLimit },
                            )
                          }
                          onSanitize={(warns) =>
                            onAuditFix(
                              `cre_${r.id}`,
                              r.text,
                              'sanitize',
                              (fixed) => onUpdateCreativeText(r.id, fixed),
                              { warnings: warns },
                            )
                          }
                          onRewriteDup={() =>
                            onAuditFix(`cre_${r.id}`, r.text, 'dedup', (fixed) =>
                              onUpdateCreativeText(r.id, fixed),
                            )
                          }
                        />
                      </>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-center text-slate-400 py-14 text-sm">1단계 활동 구성 화면에서 기록을 먼저 작성해주세요.</p>
            )}
          </div>
        </div>

        {/* 우측: 최종 저장소 */}
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">2. 학생별 통합 보관함</h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickCopyMode((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                  quickCopyMode
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'nav-utility-btn'
                }`}
              >
                <ClipboardCheck size={13} />
                <span>나이스 빠른 복사</span>
              </button>
              <button
                type="button"
                onClick={onClearTemp}
                className="px-2.5 py-1 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
              >
                비우기
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60">
            {tempCreativeResults.length > 0 ? (
              quickCopyMode ? (
                <QuickCopyList
                  items={tempCreativeResults.map((r, idx) => {
                    const itemKey = String(r.id || `tc_${idx}`);
                    return {
                      key: itemKey,
                      copyKey: `tc_copy_${itemKey}`,
                      studentNo: r.studentNo ?? idx + 1,
                      text: r.text,
                    };
                  })}
                  byteLimit={byteLimit}
                  copiedIds={copiedIds}
                  accentTone="rose"
                  onCopySingle={(t, key) => onCopy(t, key)}
                  onCopyAll={() =>
                    onCopy(
                      tempCreativeResults
                        .map((r, idx) => `${r.studentNo ?? idx + 1}번\t${r.text}`)
                        .join('\n'),
                      'tc_all',
                    )
                  }
                />
              ) : (
                tempCreativeResults.map((r, idx) => {
                  const itemKey = String(r.id || `tc_${idx}`);
                  const copyKey = `tc_copy_${itemKey}`;
                  const isCopied = Boolean(copiedIds[copyKey]);
                  const no = r.studentNo ?? idx + 1;
                  return (
                    <div
                      key={itemKey}
                      className={`surface-card p-3.5 rounded-xl border shadow-xs flex flex-col ${
                        isCopied ? 'border-emerald-400 dark:border-emerald-600' : ''
                      }`}
                    >
                      <div className="flex justify-between items-center mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                            {no}번
                          </span>
                          {isCopied && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-200">
                              복사 완료
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onCopy(r.text, copyKey)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-200'
                              : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          <span>{isCopied ? '복사됨' : '복사'}</span>
                        </button>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                        {r.text}
                      </p>
                      <NeisMetaBar
                        text={r.text}
                        byteLimit={byteLimit}
                        dupInfo={tempCreativeDuplicates[r.id ?? idx]}
                        isBusy={busyAuditId === `tc_${idx}`}
                        onShorten={() =>
                          onAuditFix(
                            `tc_${idx}`,
                            r.text,
                            'shorten',
                            (fixed) => onUpdateTempText(idx, fixed),
                            { byteLimit },
                          )
                        }
                        onSanitize={(warns) =>
                          onAuditFix(
                            `tc_${idx}`,
                            r.text,
                            'sanitize',
                            (fixed) => onUpdateTempText(idx, fixed),
                            { warnings: warns },
                          )
                        }
                        onRewriteDup={() =>
                          onAuditFix(`tc_${idx}`, r.text, 'dedup', (fixed) =>
                            onUpdateTempText(idx, fixed),
                          )
                        }
                      />
                    </div>
                  );
                })
              )
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 text-sm py-16 space-y-2 text-center">
                <ArrowDownCircle size={28} className="opacity-40" />
                <p>
                  왼쪽에서 &apos;통합 보관함으로 합치기&apos;를 누르면
                  <br />
                  학생별 활동 기록이 차례대로 모입니다.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onExportTempExcel}
              className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-4 py-2.5 rounded-xl font-bold flex justify-center items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-xs cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>엑셀(.xlsx) 저장</span>
            </button>
            <button
              type="button"
              onClick={onExportTempHwp}
              className="bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200 px-4 py-2.5 rounded-xl font-bold flex justify-center items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 text-xs cursor-pointer"
            >
              <Download size={15} />
              <span>HWP 저장</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
