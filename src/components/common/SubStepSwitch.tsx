export interface SubStepOption<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

interface SubStepSwitchProps<T extends string> {
  steps: SubStepOption<T>[];
  current: T;
  onChange: (next: T) => void;
  tone?: 'indigo' | 'emerald' | 'rose' | 'violet';
}

const ACTIVE_TONES = {
  indigo: 'bg-indigo-600 text-white shadow-xs',
  emerald: 'bg-emerald-600 text-white shadow-xs',
  rose: 'bg-rose-600 text-white shadow-xs',
  violet: 'bg-violet-600 text-white shadow-xs',
};

export function SubStepSwitch<T extends string>({
  steps,
  current,
  onChange,
  tone = 'indigo',
}: SubStepSwitchProps<T>) {
  return (
    <div
      role="tablist"
      className="inline-flex items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 gap-1"
    >
      {steps.map((step) => {
        const active = current === step.id;
        return (
          <button
            key={step.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(step.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              active
                ? ACTIVE_TONES[tone]
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>{step.label}</span>
            {typeof step.badge === 'number' && step.badge > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200'
                }`}
              >
                {step.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
