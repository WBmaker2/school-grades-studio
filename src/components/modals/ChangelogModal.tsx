import { History, Sparkles, X } from 'lucide-react';
import { CHANGELOG_ENTRIES, type ChangelogTag } from '../../data/changelog';
import { ModalDialog } from '../common/ModalDialog';

interface ChangelogModalProps {
  open: boolean;
  onClose: () => void;
}

const TAG_STYLE: Record<ChangelogTag, string> = {
  신규: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 border border-indigo-200/80 dark:border-indigo-800',
  개선: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-200 border border-teal-200/80 dark:border-teal-800',
  수정: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800',
};

export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="changelog-modal-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex-shrink-0">
              <History size={18} />
            </div>
            <div>
              <h2
                id="changelog-modal-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white"
              >
                업데이트 내역
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                생기부 스튜디오의 날짜별 주요 기능 추가 및 개선 기록입니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="업데이트 내역 닫기"
          >
            <X size={16} />
          </button>
        </div>

        <ol className="space-y-5">
          {CHANGELOG_ENTRIES.map((group, idx) => (
            <li
              key={group.date}
              className="relative pl-5 border-l-2 border-slate-200 dark:border-slate-700 space-y-2.5"
            >
              <span
                aria-hidden="true"
                className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-4 ring-[var(--bg-card)] ${
                  idx === 0 ? 'bg-indigo-600' : 'bg-slate-400 dark:bg-slate-500'
                }`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <time className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {group.date}
                </time>
                {idx === 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-600 text-white">
                    <Sparkles size={10} />
                    <span>최신</span>
                  </span>
                )}
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {group.title}
                </h3>
              </div>

              <ul className="space-y-1.5">
                {group.items.map((item, i) => (
                  <li
                    key={`${group.date}-${i}`}
                    className="surface-subtle border rounded-xl px-3 py-2 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                  >
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold flex-shrink-0 mt-0.5 ${TAG_STYLE[item.tag]}`}
                    >
                      {item.tag}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-700/80">
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
            총 {CHANGELOG_ENTRIES.length}일 업데이트 기록
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
