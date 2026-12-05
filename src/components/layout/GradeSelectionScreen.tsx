import {
  ArrowRight,
  GraduationCap,
  KeyRound,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { GRADE_META_LIST } from '../../data/prompts';
import type { GradeLevel } from '../../types/domain';
import { VibehongLogo } from '../common/VibehongLogo';

interface GradeSelectionScreenProps {
  onSelectGrade: (grade: GradeLevel) => void;
  onStartDemo: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  hasApiKey: boolean;
  onOpenApiKey: () => void;
}

const TONE_BADGE: Record<'amber' | 'emerald' | 'indigo', string> = {
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200',
  emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200',
  indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200',
};

export function GradeSelectionScreen({
  onSelectGrade,
  onStartDemo,
  darkMode,
  onToggleDarkMode,
  hasApiKey,
  onOpenApiKey,
}: GradeSelectionScreenProps) {
  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <VibehongLogo size="md" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenApiKey}
            className="nav-utility-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            <KeyRound size={14} />
            <span>{hasApiKey ? 'API 키 연결됨' : 'API 키 설정'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            className="nav-utility-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
          >
            {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            <span className="hidden sm:inline">{darkMode ? '라이트' : '다크'}</span>
          </button>
        </div>
      </div>

      <main className="my-8 sm:my-12 space-y-8 animate-fadeIn">
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800 text-xs font-bold">
            <Sparkles size={13} />
            <span>초등 교사 실무용 AI 생활기록부 작성 스튜디오</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
            담당 학년을 선택하고
            <br className="sm:hidden" /> 생기부 작성을 시작하세요
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            학년군별 발달 수준과 2022 개정 교육과정 성취기준을 반영하며, 나이스 바이트 계산 ·
            금지어 인라인 검수 · 중복도 자동 감지까지 한 번에 지원합니다.
          </p>
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={onStartDemo}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
            >
              <Sparkles size={14} />
              <span>API 키 없이 샘플 데이터로 먼저 체험하기</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {GRADE_META_LIST.map((item) => (
            <button
              key={item.grade}
              type="button"
              onClick={() => onSelectGrade(item.grade)}
              className="studio-card group text-left p-5 rounded-3xl hover:border-indigo-400 dark:hover:border-indigo-500 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${TONE_BADGE[item.tone]}`}>
                    {item.group}
                  </span>
                  <GraduationCap
                    size={18}
                    className="text-slate-400 group-hover:text-indigo-500 transition-colors"
                  />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    초등학교 {item.grade}학년
                  </h2>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 mt-0.5">
                    {item.tag}
                  </p>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.description}
                </p>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 pt-3 border-t border-slate-200/70 dark:border-slate-700/70">
                <span>스튜디오 입장</span>
                <ArrowRight
                  size={15}
                  className="text-indigo-500 group-hover:translate-x-1 transition-transform"
                />
              </div>
            </button>
          ))}
        </div>
      </main>

      <footer className="text-center text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-center gap-2 py-2">
        <ShieldCheck size={14} className="text-indigo-500" />
        <span>모든 작업과 API 키는 현재 브라우저에만 안전하게 보관되며 외부 서버로 저장되지 않습니다.</span>
      </footer>
    </div>
  );
}
