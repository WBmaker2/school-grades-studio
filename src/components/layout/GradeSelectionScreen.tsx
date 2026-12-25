import { useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  FileCheck2,
  GraduationCap,
  History,
  KeyRound,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { GRADE_META_LIST } from '../../data/prompts';
import { useAuditStore } from '../../stores/useAuditStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { GradeLevel } from '../../types/domain';
import { VibehongLogo } from '../common/VibehongLogo';

interface GradeSelectionScreenProps {
  onSelectGrade: (grade: GradeLevel) => void;
  onStartDemo: () => void;
  onStartAudit?: () => void;
  onResumeSlot: (slotId: string) => void;
  onGoHome: () => void;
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

const QUICK_STEPS = [
  { num: '1', title: '무료 API 키 연결', desc: 'Google AI Studio 무료 키 (일 500회)' },
  { num: '2', title: '학년·평가 기준 입력', desc: '2022 개정 성취기준·엑셀 평가표 지원' },
  { num: '3', title: 'AI 검수·나이스 복사', desc: '품질 코칭·금지어·항상 위 미니 복사 창' },
];

export function GradeSelectionScreen({
  onSelectGrade,
  onStartDemo,
  onStartAudit,
  onResumeSlot,
  onGoHome,
  darkMode,
  onToggleDarkMode,
  hasApiKey,
  onOpenApiKey,
}: GradeSelectionScreenProps) {
  const slots = useWorkspaceStore((s) => s.store.slots);
  const setShowChangelogModal = useUiStore((s) => s.setShowChangelogModal);
  const auditSheet = useAuditStore((s) => s.sheet);
  const auditRecordsCount = useAuditStore((s) => s.records.length);
  const auditOpenIssueCount = useAuditStore(
    (s) => s.issues.filter((i) => i.status === 'open').length,
  );

  const recentSlot = useMemo(() => {
    const withWork = slots
      .filter((s) => {
        const snap = s.snapshot;
        if (!snap?.gradeLevel) return false;
        const count =
          (snap.subjectResults?.length || 0) +
          (snap.tempSubjectResults?.length || 0) +
          (snap.behaviorResults?.length || 0) +
          (snap.behaviorBatchResults?.length || 0) +
          (snap.creativeResults?.length || 0);
        return count > 0;
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return withWork[0] ?? null;
  }, [slots]);

  const recentCount = recentSlot
    ? (recentSlot.snapshot.tempSubjectResults?.length ||
        recentSlot.snapshot.subjectResults?.length ||
        0) +
      (recentSlot.snapshot.behaviorBatchResults?.length ||
        recentSlot.snapshot.behaviorResults?.length ||
        0) +
      (recentSlot.snapshot.tempCreativeResults?.length ||
        recentSlot.snapshot.creativeResults?.length ||
        0)
    : 0;

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer flex-shrink-0"
          title="생기부 스튜디오 랜딩 페이지로 이동"
          aria-label="생기부 스튜디오 랜딩 페이지로 이동"
        >
          <VibehongLogo size="md" />
        </button>
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setShowChangelogModal(true)}
            className="nav-utility-btn inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <History size={13} className="flex-shrink-0" />
            <span className="sm:hidden">업데이트</span>
            <span className="hidden sm:inline">업데이트 내역</span>
          </button>
          <button
            type="button"
            onClick={onOpenApiKey}
            className="nav-utility-btn inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <KeyRound size={13} className="flex-shrink-0" />
            <span className="sm:hidden">{hasApiKey ? 'API 연결' : 'API 키'}</span>
            <span className="hidden sm:inline">{hasApiKey ? 'API 키 연결됨' : 'API 키 설정'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={darkMode}
            className="nav-utility-btn inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            {darkMode ? <Sun size={14} /> : <Moon size={14} />}
            <span className="hidden sm:inline">{darkMode ? '라이트' : '다크'}</span>
          </button>
        </div>
      </div>

      <main className="my-6 sm:my-10 space-y-7 animate-fadeIn">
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
            2022 개정 교육과정 전 교과 성취기준과 나이스 바이트 · 금지어 팝오버 검수 · 품질 코칭까지 한곳에서 지원합니다.
          </p>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onStartDemo}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800 transition-colors cursor-pointer"
            >
              <Sparkles size={14} />
              <span>API 키 없이 샘플 데이터로 먼저 체험하기</span>
              <ArrowRight size={13} />
            </button>
            {onStartAudit && (
              <button
                type="button"
                onClick={onStartAudit}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800 transition-colors cursor-pointer"
              >
                <FileCheck2 size={14} />
                <span>NEIS 종합일람표 바로 검수하기</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* 재방문 교사용 최근 작업 바로 이어하기 카드 */}
        {recentSlot && (
          <div className="studio-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border-indigo-200 dark:border-indigo-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center flex-shrink-0">
                <Clock size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                  최근 작업 바로 이어하기
                </p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate tabular-nums">
                  {recentSlot.name} · {recentSlot.snapshot.gradeLevel}학년 (저장된 문장 {recentCount}건)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onResumeSlot(recentSlot.id)}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-700 hover:bg-indigo-800 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>이어서 작업하기</span>
              <ArrowRight size={13} />
            </button>
          </div>
        )}

        {/* 임시저장된 종합일람표 검수 이어하기 카드 */}
        {auditSheet && auditRecordsCount > 0 && onStartAudit && (
          <div className="studio-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border-teal-200 dark:border-teal-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 flex items-center justify-center flex-shrink-0">
                <FileCheck2 size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                  진행 중인 종합일람표 검수 이어하기
                </p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate tabular-nums">
                  {auditSheet.fileName} · {auditSheet.studentCount}명 ({auditRecordsCount}건 · 잔여 오류{' '}
                  {auditOpenIssueCount}건)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onStartAudit}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>검수 이어하기</span>
              <ArrowRight size={13} />
            </button>
          </div>
        )}

        {/* 3단계 미니 흐름 가이드 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {QUICK_STEPS.map((st) => (
            <div
              key={st.num}
              className="surface-subtle border rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
            >
              <span className="w-5 h-5 rounded-full bg-indigo-700 text-white text-[11px] font-extrabold flex items-center justify-center flex-shrink-0 mt-0.5 tabular-nums">
                {st.num}
              </span>
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">{st.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{st.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {GRADE_META_LIST.map((item) => (
            <button
              key={item.grade}
              type="button"
              onClick={() => onSelectGrade(item.grade)}
              className="studio-card group text-left p-5 rounded-2xl hover:border-indigo-400 dark:hover:border-indigo-500 hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${TONE_BADGE[item.tone]}`}>
                    {item.group}
                  </span>
                  <GraduationCap
                    size={18}
                    className="text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                  />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    초등학교 {item.grade}학년
                  </h2>
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5">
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
                  className="text-indigo-600 dark:text-indigo-400 group-hover:translate-x-1 transition-transform"
                />
              </div>
            </button>
          ))}
        </div>
      </main>

      <footer className="text-center text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-center gap-2 py-2">
        <ShieldCheck size={14} className="text-indigo-600 dark:text-indigo-400" />
        <span>모든 작업은 현재 브라우저에만 보관되고 API 키는 기본으로 창을 닫으면 지워지며, 외부 서버로 저장되지 않습니다.</span>
      </footer>
    </div>
  );
}
