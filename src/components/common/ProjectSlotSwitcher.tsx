import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Edit3, FolderKanban, Plus, Trash2 } from 'lucide-react';
import type { ProjectSlotMeta } from '../../types/domain';

interface ProjectSlotSwitcherProps {
  slots: ProjectSlotMeta[];
  activeSlotId: string;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export function ProjectSlotSwitcher({
  slots,
  activeSlotId,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
}: ProjectSlotSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  const activeSlot = slots.find((s) => s.id === activeSlotId) || slots[0];

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setNewName('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative min-w-0 flex-1 sm:flex-initial max-w-[140px] sm:max-w-[190px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="nav-utility-btn inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold cursor-pointer max-w-full"
        title="과목·학기별 작업 슬롯 전환"
      >
        <FolderKanban size={13} className="text-indigo-500 flex-shrink-0" />
        <span className="truncate">{activeSlot?.name || '기본 프로젝트'}</span>
        <ChevronDown size={12} className="flex-shrink-0 opacity-70" />
      </button>

      {open && (
        <div className="surface-card absolute left-0 mt-2 w-72 rounded-2xl border shadow-2xl p-3 space-y-2.5 z-[90] animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
              과목·프로젝트 슬롯 ({slots.length})
            </span>
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
            {slots.map((slot) => {
              const isActive = slot.id === activeSlotId;
              const isEditing = editingId === slot.id;
              return (
                <div
                  key={slot.id}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-colors ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-bold'
                      : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  {isEditing ? (
                    <form
                      className="flex items-center gap-1 flex-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editDraft.trim()) onRename(slot.id, editDraft.trim());
                        setEditingId(null);
                      }}
                    >
                      <input
                        type="text"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="surface-input flex-1 px-2 py-0.5 rounded-lg border text-xs min-w-0"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="p-1 text-emerald-600 cursor-pointer"
                        title="저장"
                      >
                        <Check size={13} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(slot.id);
                          setOpen(false);
                        }}
                        className="flex-1 text-left truncate cursor-pointer"
                      >
                        {slot.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(slot.id);
                          setEditDraft(slot.name);
                        }}
                        className="p-1 text-slate-400 hover:text-sky-600 cursor-pointer"
                        title="이름 변경"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(slot.id)}
                        className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        title="복제"
                      >
                        <Copy size={12} />
                      </button>
                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDelete(slot.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="삭제"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCreate();
            }}
            className="flex gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-700"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="새 슬롯 (예: 1학기 수학)"
              maxLength={24}
              className="surface-input flex-1 px-2.5 py-1.5 rounded-xl border text-xs min-w-0"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer flex-shrink-0"
            >
              <Plus size={13} />
              <span>추가</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
