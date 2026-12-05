import { useState } from 'react';
import {
  ArrowDownCircle,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import type { AuditFixMode, CoachIssue, DuplicateInfo, NeisWarning } from '../../types/neis';
import { checkNeisWarnings } from '../../utils/neis';
import { HighlightedNeisText } from './HighlightedNeisText';
import { NeisMetaBar } from './NeisMetaBar';
import { QuickCopyList } from './QuickCopyList';
import { SentenceDiffBar } from './SentenceDiffBar';

export interface StoredSentenceItem {
  id: string | number;
  text: string;
  studentNo?: number;
}

interface FinalStoragePaneProps {
  items: StoredSentenceItem[];
  duplicates: Record<string | number, DuplicateInfo>;
  byteLimit: number;
  accentTone: 'emerald' | 'rose';
  keyPrefix: string;
  emptyText: string;
  copiedIds: Record<string, boolean>;
  busyAuditId: string | null;
  onClear: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onAuditFix: (
    auditKey: string,
    text: string,
    mode: AuditFixMode,
    apply: (fixed: string) => void,
    extra?: { byteLimit?: number; warnings?: NeisWarning[]; coachIssues?: CoachIssue[] },
  ) => void;
  onUpdateText: (idx: number, fixed: string) => void;
  onExportExcel: () => void;
  onExportHwp: () => void;
}

export function FinalStoragePane({
  items,
  duplicates,
  byteLimit,
  accentTone,
  keyPrefix,
  emptyText,
  copiedIds,
  busyAuditId,
  onClear,
  onCopy,
  onAuditFix,
  onUpdateText,
  onExportExcel,
  onExportHwp,
}: FinalStoragePaneProps) {
  const [quickCopyMode, setQuickCopyMode] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">2. 학생별 통합 보관함</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setQuickCopyMode((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer transition-colors ${
              quickCopyMode ? 'bg-emerald-600 text-white border-emerald-600' : 'nav-utility-btn'
            }`}
            title="키보드(↑↓/Enter)와 원클릭으로 나이스에 빠르게 입력"
          >
            <ClipboardCheck size={13} />
            <span>나이스 빠른 복사</span>
          </button>
          <button
            type="button"
            onClick={onClear}
            className="px-2.5 py-1 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg border border-rose-200 dark:border-rose-800 text-xs font-semibold cursor-pointer"
          >
            비우기
          </button>
        </div>
      </div>

      <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60">
        {items.length > 0 ? (
          quickCopyMode ? (
            <QuickCopyList
              items={items.map((r, idx) => {
                const itemKey = String(r.id || `${keyPrefix}_${idx}`);
                return {
                  key: itemKey,
                  copyKey: `${keyPrefix}_copy_${itemKey}`,
                  studentNo: r.studentNo ?? idx + 1,
                  text: r.text,
                };
              })}
              byteLimit={byteLimit}
              copiedIds={copiedIds}
              accentTone={accentTone}
              onCopySingle={(t, key) => onCopy(t, key)}
              onCopyAll={() =>
                onCopy(
                  items.map((r, idx) => `${r.studentNo ?? idx + 1}번\t${r.text}`).join('\n'),
                  `${keyPrefix}_all`,
                )
              }
            />
          ) : (
            items.map((r, idx) => {
              const itemKey = String(r.id || `${keyPrefix}_${idx}`);
              const copyKey = `${keyPrefix}_copy_${itemKey}`;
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
                  <HighlightedNeisText
                    text={r.text}
                    onQuickSanitize={() =>
                      onAuditFix(
                        `${keyPrefix}_${idx}`,
                        r.text,
                        'sanitize',
                        (fixed) => onUpdateText(idx, fixed),
                        { warnings: checkNeisWarnings(r.text) },
                      )
                    }
                  />
                  <NeisMetaBar
                    text={r.text}
                    byteLimit={byteLimit}
                    dupInfo={duplicates[r.id ?? idx]}
                    isBusy={busyAuditId === `${keyPrefix}_${idx}`}
                    onShorten={() =>
                      onAuditFix(
                        `${keyPrefix}_${idx}`,
                        r.text,
                        'shorten',
                        (fixed) => onUpdateText(idx, fixed),
                        { byteLimit },
                      )
                    }
                    onSanitize={(warns) =>
                      onAuditFix(
                        `${keyPrefix}_${idx}`,
                        r.text,
                        'sanitize',
                        (fixed) => onUpdateText(idx, fixed),
                        { warnings: warns },
                      )
                    }
                    onRewriteDup={() =>
                      onAuditFix(`${keyPrefix}_${idx}`, r.text, 'dedup', (fixed) =>
                        onUpdateText(idx, fixed),
                      )
                    }
                    onCoachUpgrade={(issues) =>
                      onAuditFix(
                        `${keyPrefix}_${idx}`,
                        r.text,
                        'coach',
                        (fixed) => onUpdateText(idx, fixed),
                        { coachIssues: issues },
                      )
                    }
                  />
                  <SentenceDiffBar
                    historyKey={`${keyPrefix}_${idx}`}
                    currentText={r.text}
                    onRestore={(prevText) => onUpdateText(idx, prevText)}
                  />
                </div>
              );
            })
          )
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400 text-sm py-16 space-y-2 text-center">
            <ArrowDownCircle size={28} className="opacity-40" />
            <p className="whitespace-pre-line">{emptyText}</p>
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
          <span>한글(.hwpx) 저장</span>
        </button>
      </div>
    </div>
  );
}
