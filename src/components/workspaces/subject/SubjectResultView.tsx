import { useMemo, useState } from 'react';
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
import type { SubjectResultItem } from '../../../types/domain';
import type { AuditFixMode, DuplicateInfo, NeisWarning } from '../../../types/neis';
import { levelTone } from '../../../utils/evalLevels';
import { NeisMetaBar } from '../../common/NeisMetaBar';
import { QuickCopyList } from '../../common/QuickCopyList';

interface SubjectResultViewProps {
  subjectResults: SubjectResultItem[];
  tempSubjectResults: SubjectResultItem[];
  subjectDuplicates: Record<string | number, DuplicateInfo>;
  tempSubjectDuplicates: Record<string | number, DuplicateInfo>;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  isGenerating: boolean;
  onAddMore: (count: number) => void;
  onResetCopied: () => void;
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
  onUpdateSubjectText: (id: string | number, fixed: string) => void;
  onUpdateTempText: (idx: number, fixed: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
}

export function SubjectResultView({
  subjectResults,
  tempSubjectResults,
  subjectDuplicates,
  tempSubjectDuplicates,
  copiedIds,
  busyAuditId,
  isGenerating,
  onAddMore,
  onResetCopied,
  onMergeToTemp,
  onClearTemp,
  onCopy,
  onEditChange,
  onToggleEdit,
  onRegenerate,
  onDelete,
  onAuditFix,
  onUpdateSubjectText,
  onUpdateTempText,
  onExportExcel,
  onExportHwp,
}: SubjectResultViewProps) {
  const [additionalCount, setAdditionalCount] = useState(1);
  const [quickCopyMode, setQuickCopyMode] = useState(false);

  const groups = useMemo(() => {
    const out: Array<{ key: string; position: number | null; items: SubjectResultItem[] }> = [];
    const map = new Map<number, { key: string; position: number; items: SubjectResultItem[] }>();
    subjectResults.forEach((r) => {
      if (r.position === undefined || r.position === null) {
        out.push({ key: `x_${r.id}`, position: null, items: [r] });
      } else {
        if (!map.has(r.position)) {
          const g = { key: `p_${r.position}`, position: r.position, items: [] };
          map.set(r.position, g);
          out.push(g);
        }
        map.get(r.position)!.items.push(r);
      }
    });
    return out;
  }, [subjectResults]);

  const hasMultipleItems = useMemo(
    () =>
      subjectResults.some(
        (x) => x.itemIndex !== undefined && x.itemIndex !== subjectResults[0]?.itemIndex,
      ),
    [subjectResults],
  );

  const dupCount = Object.keys(subjectDuplicates).length;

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
              className="p-1 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 rounded-lg cursor-pointer"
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
        <button
          type="button"
          onClick={onResetCopied}
          className="nav-utility-btn text-xs font-semibold px-3 py-1.5 rounded-xl cursor-pointer"
        >
          복사 표시 초기화
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 좌측: 생성된 문장 */}
        <div className="space-y-3">
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              1. 방금 생성된 문장 (학생 번호별)
            </h3>
            <button
              type="button"
              onClick={onMergeToTemp}
              className="bg-indigo-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs hover:bg-indigo-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowDownCircle size={15} />
              <span>최종 저장소로 합치기</span>
            </button>
          </div>

          <div className="surface-subtle space-y-3 max-h-[560px] overflow-y-auto pr-1 p-3.5 rounded-2xl border">
            {subjectResults.length > 0 ? (
              groups.map((group) => (
                <div key={group.key} className="surface-card rounded-2xl border shadow-xs p-3.5 space-y-2.5">
                  {group.position !== null && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold">
                      {group.position + 1}번
                    </span>
                  )}
                  {group.items.map((r) => {
                    const copyKey = `subj_${r.id}`;
                    const isCopied = Boolean(copiedIds[copyKey]);
                    return (
                      <div key={r.id} className="surface-subtle p-3 rounded-xl border">
                        {r.isBlank ? (
                          <p className="text-xs font-semibold text-slate-400">전학생 · 빈칸</p>
                        ) : r.isEditing ? (
                          <div className="flex flex-col gap-2">
                            <textarea
                              className="surface-input w-full p-2.5 border rounded-xl text-sm"
                              value={r.text}
                              onChange={(e) => onEditChange(r.id, e.target.value)}
                              rows={3}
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
                            <div className="flex justify-between items-start mb-1.5 gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${levelTone(
                                    r.levelId || r.level,
                                  )}`}
                                >
                                  {r.level}
                                </span>
                                {r.itemLabel && hasMultipleItems && (
                                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200">
                                    {r.itemLabel}
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onCopy(r.text, copyKey)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isCopied
                                      ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60'
                                      : 'text-slate-400 hover:text-indigo-600'
                                  }`}
                                  title="복사"
                                >
                                  {isCopied ? <Check size={14} /> : <Copy size={14} />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRegenerate(r.id)}
                                  disabled={r.isLoading}
                                  className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg cursor-pointer"
                                  title="다른 표현으로 재작성"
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
                                  title="직접 수정"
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
                              byteLimit={1500}
                              dupInfo={subjectDuplicates[r.id]}
                              isBusy={busyAuditId === `subj_${r.id}`}
                              onShorten={() =>
                                onAuditFix(`subj_${r.id}`, r.text, 'shorten', (fixed) =>
                                  onUpdateSubjectText(r.id, fixed),
                                )
                              }
                              onSanitize={(warns) =>
                                onAuditFix(
                                  `subj_${r.id}`,
                                  r.text,
                                  'sanitize',
                                  (fixed) => onUpdateSubjectText(r.id, fixed),
                                  { warnings: warns },
                                )
                              }
                              onRewriteDup={() =>
                                onAuditFix(`subj_${r.id}`, r.text, 'dedup', (fixed) =>
                                  onUpdateSubjectText(r.id, fixed),
                                )
                              }
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            ) : (
              <p className="text-center text-slate-400 py-14 text-sm">
                평가요소 설정에서 문장을 생성하거나 추가 생성 버튼을 눌러주세요.
              </p>
            )}
          </div>
        </div>

        {/* 우측: 최종 저장소 + 나이스 복붙 모드 */}
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
              2. 최종 저장소 (학생별 통합)
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickCopyMode((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
                  quickCopyMode
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'nav-utility-btn'
                }`}
                title="나이스 반화면 입력에 최적화된 원클릭 복사 리스트"
              >
                <ClipboardCheck size={13} />
                <span>나이스 복붙 모드</span>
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
            {tempSubjectResults.length > 0 ? (
              quickCopyMode ? (
                <QuickCopyList
                  items={tempSubjectResults.map((r, idx) => {
                    const itemKey = String(r.id || `ts_${idx}`);
                    return {
                      key: itemKey,
                      copyKey: `ts_copy_${itemKey}`,
                      studentNo: r.studentNo ?? idx + 1,
                      text: r.text,
                    };
                  })}
                  byteLimit={1500}
                  copiedIds={copiedIds}
                  accentTone="emerald"
                  onCopySingle={(t, key) => onCopy(t, key)}
                  onCopyAll={() =>
                    onCopy(
                      tempSubjectResults
                        .map((r, idx) => `${r.studentNo ?? idx + 1}번\t${r.text}`)
                        .join('\n'),
                      'ts_all',
                    )
                  }
                />
              ) : (
                tempSubjectResults.map((r, idx) => {
                  const itemKey = String(r.id || `ts_${idx}`);
                  const copyKey = `ts_copy_${itemKey}`;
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
                        byteLimit={1500}
                        dupInfo={tempSubjectDuplicates[r.id ?? idx]}
                        isBusy={busyAuditId === `ts_${idx}`}
                        onShorten={() =>
                          onAuditFix(`ts_${idx}`, r.text, 'shorten', (fixed) =>
                            onUpdateTempText(idx, fixed),
                          )
                        }
                        onSanitize={(warns) =>
                          onAuditFix(
                            `ts_${idx}`,
                            r.text,
                            'sanitize',
                            (fixed) => onUpdateTempText(idx, fixed),
                            { warnings: warns },
                          )
                        }
                        onRewriteDup={() =>
                          onAuditFix(`ts_${idx}`, r.text, 'dedup', (fixed) =>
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
                  왼쪽에서 &apos;최종 저장소로 합치기&apos;를 누르면
                  <br />
                  학생별 문장이 순서대로 이어집니다.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onExportExcel}
              className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-200 px-4 py-2.5 rounded-xl font-bold flex justify-center items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-xs cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>엑셀(.xlsx) 저장</span>
            </button>
            <button
              type="button"
              onClick={onExportHwp}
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
