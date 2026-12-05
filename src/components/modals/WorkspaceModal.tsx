import { useEffect, useRef } from 'react';
import {
  Archive,
  Database,
  Download,
  HardDrive,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import { ModalDialog } from '../common/ModalDialog';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  onExportBackup: () => void;
  onExportAllBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenPresetShare: () => void;
  onOpenCustomRules: () => void;
  onResetAll: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function WorkspaceModal({
  open,
  onClose,
  onExportBackup,
  onExportAllBackup,
  onImportBackup,
  onOpenPresetShare,
  onOpenCustomRules,
  onResetAll,
}: WorkspaceModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const storageUsage = useWorkspaceStore((s) => s.storageUsage);
  const slotCount = useWorkspaceStore((s) => s.store.slots.length);
  const refreshStorageUsage = useWorkspaceStore((s) => s.refreshStorageUsage);

  useEffect(() => {
    if (open) {
      void refreshStorageUsage();
    }
  }, [open, refreshStorageUsage]);

  return (
    <ModalDialog open={open} onClose={onClose} titleId="workspace-modal-title" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="flex justify-between items-start gap-2">
          <div>
            <h1
              id="workspace-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Database size={18} className="text-indigo-600 dark:text-indigo-400" />
              <span>데이터 백업 · 복원 · 협업 공유</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              모든 작업은 브라우저 IndexedDB에 자동 저장되며, JSON 백업이나 동학년 프리셋으로 자유롭게 옮길 수 있습니다.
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 text-left space-y-1 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
              <Download size={14} />
              <span>현재 슬롯 백업</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              활성 슬롯 1개를 JSON 파일로 저장합니다.
            </p>
          </button>

          <button
            type="button"
            onClick={onExportAllBackup}
            className="p-3.5 rounded-2xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 hover:bg-violet-100/70 dark:hover:bg-violet-900/50 text-left space-y-1 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 font-bold text-xs">
              <Archive size={14} />
              <span>전체 슬롯 백업</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              총 {slotCount}개 슬롯을 한 번에 백업합니다.
            </p>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-3.5 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 text-left space-y-1 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
              <Upload size={14} />
              <span>백업 파일 복원</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              단일·전체 슬롯 백업을 자동 판별해 복원합니다.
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPresetShare();
            }}
            className="surface-card border rounded-xl p-3 flex items-center gap-2.5 text-left hover:border-indigo-400 cursor-pointer transition-colors"
          >
            <Share2 size={16} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">동학년 협업 프리셋 공유</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                평가요소 틀·문체·행사만 링크/코드로 공유
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCustomRules();
            }}
            className="surface-card border rounded-xl p-3 flex items-center gap-2.5 text-left hover:border-amber-400 cursor-pointer transition-colors"
          >
            <ShieldAlert size={16} className="text-amber-500 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">커스텀 금지어 사전</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                우리 학교 맞춤 기재 유의어 등록·관리
              </p>
            </div>
          </button>
        </div>

        {storageUsage && (
          <div className="surface-subtle border rounded-2xl p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                <HardDrive size={13} className="text-indigo-500" />
                <span>
                  로컬 저장소 ({storageUsage.backend === 'indexeddb' ? 'IndexedDB 대용량' : 'localStorage'})
                </span>
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                데이터 {formatBytes(storageUsage.usedBytes)}
                {storageUsage.percent !== null ? ` (${storageUsage.percent}%)` : ''}
              </span>
            </div>
            {storageUsage.percent !== null && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    storageUsage.percent > 80 ? 'bg-rose-500' : 'bg-indigo-500'
                  }`}
                  style={{ width: `${Math.max(2, storageUsage.percent)}%` }}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onResetAll}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/60 cursor-pointer flex items-center gap-1.5"
          >
            <Trash2 size={13} />
            <span>현재 슬롯 초기화</span>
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
