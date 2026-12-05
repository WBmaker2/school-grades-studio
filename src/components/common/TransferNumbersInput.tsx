import { Users } from 'lucide-react';
import { parseTransferNumbers } from '../../utils/text';

interface TransferNumbersInputProps {
  value: string;
  onChange: (value: string) => void;
  tone?: 'indigo' | 'rose';
}

export function TransferNumbersInput({
  value,
  onChange,
  tone = 'indigo',
}: TransferNumbersInputProps) {
  const parsed = parseTransferNumbers(value);
  const badgeTone =
    tone === 'rose'
      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-200'
      : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200';

  return (
    <div className="surface-subtle p-4 rounded-2xl border space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <Users size={15} className="text-slate-500 dark:text-slate-400" />
          <span>결번 · 전출 학생 번호 건너뛰기</span>
          <span className="text-[11px] font-normal text-slate-400">(선택)</span>
        </label>
        {parsed.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {parsed.map((n) => (
              <span key={n} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${badgeTone}`}>
                {n}번 비움
              </span>
            ))}
          </div>
        )}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="예: 5, 14 (쉼표나 띄어쓰기로 입력하면 해당 번호를 비워두고 다음 번호로 이어서 배정합니다)"
        className="surface-input w-full px-3.5 py-2 rounded-xl border text-xs sm:text-sm"
      />
    </div>
  );
}
