import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import { ModalDialog } from '../common/ModalDialog';

export function PiiWarningModal() {
  const piiModal = useUiStore((s) => s.piiModal);
  const resolvePiiModal = useUiStore((s) => s.resolvePiiModal);

  if (!piiModal) return null;

  return (
    <ModalDialog
      open={Boolean(piiModal)}
      onClose={() => resolvePiiModal('cancel')}
      titleId="pii-warning-title"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert size={20} className="text-rose-600 dark:text-rose-400 flex-shrink-0" />
            <h1 id="pii-warning-title" className="text-base font-extrabold text-slate-900 dark:text-white">
              AI 전송 전 개인정보 감지
            </h1>
          </div>
          <button
            type="button"
            onClick={() => resolvePiiModal('cancel')}
            aria-label="취소"
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          입력하신 내용에서 학생 실명이나 연락처·학교명 등 개인정보로 보이는 표현이 발견되었습니다.
          외부 AI API 전송 전 자동으로 가려(마스킹) 안전하게 생성할 수 있습니다.
        </p>

        <ul className="space-y-1.5">
          {piiModal.findings.map((f) => (
            <li
              key={f.category}
              className={`text-xs px-3 py-2 rounded-xl border ${
                f.severity === 'high'
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
              }`}
            >
              <strong className="mr-1.5">[{f.category}]</strong>
              <span>{f.matches.join(', ')}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => resolvePiiModal('cancel')}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
          >
            직접 수정하기
          </button>
          {!piiModal.hasHighSeverity && (
            <button
              type="button"
              onClick={() => resolvePiiModal('proceed')}
              className="px-4 py-2 rounded-xl text-xs font-bold border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/50 cursor-pointer"
            >
              오탐임 · 그대로 전송
            </button>
          )}
          <button
            type="button"
            onClick={() => resolvePiiModal('mask')}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck size={14} />
            <span>자동 마스킹 후 생성</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
