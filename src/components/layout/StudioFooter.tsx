import { ShieldCheck } from 'lucide-react';

interface StudioFooterProps {
  selectedModel: string;
  lastSavedAt: string;
}

export function StudioFooter({ selectedModel, lastSavedAt }: StudioFooterProps) {
  return (
    <footer className="mt-8 pt-4 border-t border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex items-center gap-2">
        <ShieldCheck size={15} className="text-indigo-500 flex-shrink-0" />
        <span>
          나이스 바이트·기재유의어·중복도 실시간 검수가 적용되며 작업 내용은 브라우저에 자동 저장됩니다.
        </span>
      </div>
      <div className="flex items-center gap-2 whitespace-nowrap font-semibold text-slate-400 dark:text-slate-400">
        {lastSavedAt && <span>저장 {lastSavedAt}</span>}
        <span>·</span>
        <span>{selectedModel}</span>
      </div>
    </footer>
  );
}
