import { useRef } from 'react';
import { Database, Download, Trash2, Upload, X } from 'lucide-react';
import { ModalDialog } from '../common/ModalDialog';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAll: () => void;
}

export function WorkspaceModal({
  open,
  onClose,
  onExportBackup,
  onImportBackup,
  onResetAll,
}: WorkspaceModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <ModalDialog open={open} onClose={onClose} titleId="workspace-modal-title" maxWidthClass="max-w-lg">
      <div className="space-y-5">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="workspace-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Database size={18} className="text-indigo-600 dark:text-indigo-400" />
              <span>작업 데이터 백업 · 복원 · 배포</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              모든 작업은 브라우저에 자동 저장되며, JSON 파일로 다른 PC에서도 이어서 작업할 수 있습니다.
            </p>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onExportBackup}
            className="p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 text-left space-y-1 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-sm">
              <Download size={16} />
              <span>JSON 백업 저장</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              입력한 평가요소와 교과·행발·창체·문장도구 결과를 파일로 백업합니다.
            </p>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 text-left space-y-1 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
              <Upload size={16} />
              <span>JSON 백업 복원</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              저장해 둔 백업 파일을 불러와 작업 상태를 즉시 복원합니다.
            </p>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (fileInputRef.current) fileInputRef.current.value = '';
              if (f) onImportBackup(f);
            }}
          />
        </div>

        <div className="surface-subtle border rounded-2xl p-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p className="font-extrabold text-slate-800 dark:text-slate-100">Vite 정적 배포 아키텍처</p>
          <p>
            현재 앱은 <strong>Vite + React + TypeScript</strong> 모듈 구조로 빌드되어{' '}
            <code className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              npm run build
            </code>{' '}
            결과물(<code className="px-1 py-0.5 rounded bg-white dark:bg-slate-800">dist/</code>)을
            Vercel · Cloudflare Pages · GitHub Pages에 바로 정적 배포할 수 있습니다.
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onResetAll}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer flex items-center gap-1.5"
          >
            <Trash2 size={13} />
            <span>전체 작업 초기화</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            닫기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
