interface VibehongLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function VibehongLogo({ size = 'md', className = '' }: VibehongLogoProps) {
  const dim = size === 'lg' ? 36 : size === 'sm' ? 24 : 28;
  const textSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-base';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vh-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="55%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#0ea5e9" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#vh-grad)" />
        <path
          d="M10.5 12.5L16 24.5L21.5 12.5"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.5" cy="13" r="2.6" fill="#FDE68A" />
      </svg>
      <span
        className={`font-black tracking-tight text-slate-900 dark:text-white whitespace-nowrap ${textSize}`}
      >
        생기부 <span className="text-indigo-600 dark:text-indigo-400">스튜디오</span>
      </span>
    </span>
  );
}
