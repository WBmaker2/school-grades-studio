import { Trash2 } from 'lucide-react';
import type { ConfirmModalState } from '../../types/neis';
import { ModalDialog } from '../common/ModalDialog';

interface ConfirmModalProps {
  modal: ConfirmModalState;
  onClose: () => void;
}

export function ConfirmModal({ modal, onClose }: ConfirmModalProps) {
  return (
    <ModalDialog
      open={modal.isOpen}
      onClose={onClose}
      titleId="confirm-modal-title"
      maxWidthClass="max-w-sm"
    >
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <div className="bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300 p-3 rounded-2xl w-fit mx-auto">
            <Trash2 size={22} />
          </div>
          <h1 id="confirm-modal-title" className="font-extrabold text-base text-slate-900 dark:text-white">
            확인
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{modal.message}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="py-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer text-xs"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => {
              modal.onConfirm?.();
              onClose();
            }}
            className="py-2.5 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-colors shadow-sm cursor-pointer text-xs"
          >
            실행하기
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
