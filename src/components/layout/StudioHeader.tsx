import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Database,
  GraduationCap,
  Heart,
  KeyRound,
  Layers,
  Moon,
  Sun,
} from 'lucide-react';
import type { GradeLevel, ProjectSlotMeta, WorkspaceId } from '../../types/domain';
import { ProjectSlotSwitcher } from '../common/ProjectSlotSwitcher';
import { VibehongLogo } from '../common/VibehongLogo';

interface StudioHeaderProps {
  gradeLevel: GradeLevel;
  workspace: WorkspaceId;
  onWorkspaceChange: (id: WorkspaceId) => void;
  onResetGrade: () => void;
  projectSlots: ProjectSlotMeta[];
  activeSlotId: string;
  onSelectSlot: (id: string) => void;
  onCreateSlot: (name: string) => void;
  onRenameSlot: (id: string, name: string) => void;
  onDuplicateSlot: (id: string) => void;
  onDeleteSlot: (id: string) => void;
  counts: Record<WorkspaceId, number>;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  hasApiKey: boolean;
  onOpenApiKey: () => void;
  onOpenWorkspaceModal: () => void;
  lastSavedAt: string;
  headerFolded: boolean;
  onToggleHeaderFold: (folded: boolean) => void;
}

const WORKSPACE_TABS: Array<{
  id: WorkspaceId;
  label: string;
  shortLabel: string;
  icon: typeof BookOpen;
  activeClass: string;
}> = [
  {
    id: 'subject',
    label: '교과평가',
    shortLabel: '교과',
    icon: BookOpen,
    activeClass: 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25',
  },
  {
    id: 'behavior',
    label: '행동발달',
    shortLabel: '행발',
    icon: Heart,
    activeClass: 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/25',
  },
  {
    id: 'creative',
    label: '창의체험',
    shortLabel: '창체',
    icon: Compass,
    activeClass: 'bg-rose-600 text-white shadow-sm shadow-rose-500/25',
  },
  {
    id: 'tools',
    label: '문장 도우미',
    shortLabel: '도우미',
    icon: Layers,
    activeClass: 'bg-violet-600 text-white shadow-sm shadow-violet-500/25',
  },
];

export function StudioHeader({
  gradeLevel,
  workspace,
  onWorkspaceChange,
  onResetGrade,
  projectSlots,
  activeSlotId,
  onSelectSlot,
  onCreateSlot,
  onRenameSlot,
  onDuplicateSlot,
  onDeleteSlot,
  counts,
  darkMode,
  onToggleDarkMode,
  hasApiKey,
  onOpenApiKey,
  onOpenWorkspaceModal,
  lastSavedAt,
  headerFolded,
  onToggleHeaderFold,
}: StudioHeaderProps) {
  return (
    <header className="studio-header border-b sticky top-0 z-50 backdrop-blur-xl transition-colors duration-200">
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-5 flex flex-col gap-2 ${
          headerFolded ? 'py-2' : 'pt-3 pb-2.5'
        }`}
      >
        {!headerFolded && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            {/* 좌측: 로고 + 학년 배지 + 자동저장 */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onResetGrade}
                className="flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer flex-shrink-0"
                title="학년 선택 화면으로 이동"
              >
                <VibehongLogo size="sm" />
                <span className="hidden lg:inline text-slate-300 dark:text-slate-600">|</span>
                <span className="hidden lg:inline font-bold text-slate-800 dark:text-slate-100 text-sm tracking-tight whitespace-nowrap">
                  생기부 스튜디오
                </span>
              </button>
              <button
                type="button"
                onClick={onResetGrade}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer whitespace-nowrap flex-shrink-0"
                title="클릭하여 학년군 변경"
              >
                <GraduationCap size={13} />
                <span>{gradeLevel}학년</span>
              </button>
              <ProjectSlotSwitcher
                slots={projectSlots}
                activeSlotId={activeSlotId}
                onSelect={onSelectSlot}
                onCreate={onCreateSlot}
                onRename={onRenameSlot}
                onDuplicate={onDuplicateSlot}
                onDelete={onDeleteSlot}
              />
              {lastSavedAt && (
                <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-400 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>임시저장 {lastSavedAt}</span>
                </span>
              )}
            </div>

            {/* 우측: 반화면(650~800px)에서도 줄바꿈 없이 정렬되는 컴팩트 유틸리티 */}
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={onOpenWorkspaceModal}
                className="nav-utility-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                title="작업 데이터 백업 · 복원 · 초기화"
              >
                <Database size={13} />
                <span className="hidden sm:inline">데이터</span>
              </button>
              <button
                type="button"
                onClick={onOpenApiKey}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap border transition-colors ${
                  hasApiKey
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                    : 'nav-utility-btn'
                }`}
                title="Gemini API 키 및 모델 설정"
              >
                <KeyRound size={13} />
                <span>{hasApiKey ? 'API 연결됨' : 'API 설정'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-pressed={darkMode}
                className="nav-utility-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                title={darkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
              >
                {darkMode ? <Sun size={13} /> : <Moon size={13} />}
                <span className="hidden md:inline">{darkMode ? '라이트' : '다크'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleHeaderFold(true)}
                aria-expanded="true"
                title="상단 바 접기"
                className="nav-utility-btn inline-flex items-center px-2 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <ChevronUp size={14} />
              </button>
            </div>
          </div>
        )}

        {/* 4대 핵심 워크스페이스 네비게이션 */}
        <div
          className={`flex items-center gap-1.5 ${
            headerFolded ? '' : 'pt-2 border-t border-slate-200/70 dark:border-slate-700/70'
          }`}
        >
          <nav
            aria-label="생기부 작업 공간"
            className="grid grid-cols-4 sm:flex flex-1 min-w-0 items-center gap-1.5"
          >
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = workspace === tab.id;
              const count = counts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onWorkspaceChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center justify-center gap-1.5 px-2 sm:px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? tab.activeClass
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Icon size={14} className="flex-shrink-0" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {headerFolded && (
            <button
              type="button"
              onClick={() => onToggleHeaderFold(false)}
              aria-expanded="false"
              className="nav-utility-btn flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <ChevronDown size={14} />
              <span className="hidden sm:inline">펼치기</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
