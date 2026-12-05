import { useMemo } from 'react';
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
  Lock,
  Moon,
  Share2,
  Sun,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { ProjectSlotMeta, WorkspaceId } from '../../types/domain';
import { ProjectSlotSwitcher } from '../common/ProjectSlotSwitcher';
import { VibehongLogo } from '../common/VibehongLogo';

interface StudioHeaderProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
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

export function StudioHeader({ darkMode, onToggleDarkMode }: StudioHeaderProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const store = useWorkspaceStore((s) => s.store);
  const lastSavedAt = useWorkspaceStore((s) => s.lastSavedAt);
  const setGradeLevel = useWorkspaceStore((s) => s.setGradeLevel);
  const selectProjectSlot = useWorkspaceStore((s) => s.selectProjectSlot);
  const createProjectSlot = useWorkspaceStore((s) => s.createProjectSlot);
  const renameProjectSlot = useWorkspaceStore((s) => s.renameProjectSlot);
  const duplicateProjectSlot = useWorkspaceStore((s) => s.duplicateProjectSlot);
  const deleteProjectSlot = useWorkspaceStore((s) => s.deleteProjectSlot);

  const subjectCount = useWorkspaceStore(
    (s) => s.tempSubjectResults.length || s.subjectResults.length,
  );
  const behaviorCount = useWorkspaceStore(
    (s) => s.behaviorBatchResults.length || s.behaviorResults.length,
  );
  const creativeCount = useWorkspaceStore(
    (s) => s.tempCreativeResults.length || s.creativeResults.length,
  );
  const toolsCount = useWorkspaceStore(
    (s) => s.similarSentenceResults.length + s.cumulativeResults.length,
  );

  const apiKey = useSettingsStore((s) => s.apiKey);
  const apiKeyMode = useSettingsStore((s) => s.apiKeyMode);

  const workspace = useUiStore((s) => s.workspace);
  const headerFolded = useUiStore((s) => s.headerFolded);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setHeaderFolded = useUiStore((s) => s.setHeaderFolded);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowWorkspaceModal = useUiStore((s) => s.setShowWorkspaceModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);

  const projectSlots: ProjectSlotMeta[] = useMemo(
    () => store.slots.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
    [store.slots],
  );

  const counts: Record<WorkspaceId, number> = {
    subject: subjectCount,
    behavior: behaviorCount,
    creative: creativeCount,
    tools: toolsCount,
  };

  if (!gradeLevel) return null;
  const hasApiKey = Boolean(apiKey);

  return (
    <header className="studio-header border-b sticky top-0 z-50 backdrop-blur-xl transition-colors duration-200">
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-5 flex flex-col gap-2 ${
          headerFolded ? 'py-2' : 'pt-3 pb-2.5'
        }`}
      >
        {!headerFolded && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setGradeLevel(null)}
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
                onClick={() => setGradeLevel(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-colors cursor-pointer whitespace-nowrap flex-shrink-0"
                title="클릭하여 학년군 변경"
              >
                <GraduationCap size={13} />
                <span>{gradeLevel}학년</span>
              </button>
              <ProjectSlotSwitcher
                slots={projectSlots}
                activeSlotId={store.activeSlotId}
                onSelect={(id) => {
                  selectProjectSlot(id);
                  setToast({ type: 'info', message: '선택한 과목·프로젝트 슬롯으로 전환했습니다.' });
                }}
                onCreate={(name) => {
                  createProjectSlot(name);
                  setToast({ type: 'success', message: `'${name}' 슬롯을 새로 만들었습니다.` });
                }}
                onRename={(id, name) => {
                  renameProjectSlot(id, name);
                  setToast({ type: 'success', message: `슬롯 이름을 '${name}'(으)로 변경했습니다.` });
                }}
                onDuplicate={(id) => {
                  duplicateProjectSlot(id);
                  setToast({ type: 'success', message: '현재 슬롯을 복제했습니다.' });
                }}
                onDelete={(id) =>
                  askConfirm('선택한 프로젝트 슬롯을 삭제할까요?', () => {
                    deleteProjectSlot(id);
                    setToast({ type: 'success', message: '프로젝트 슬롯이 삭제되었습니다.' });
                  })
                }
              />
              {lastSavedAt && (
                <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-400 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>임시저장 {lastSavedAt}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setShowPresetShareModal(true)}
                className="nav-utility-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                title="동학년 협업 프리셋 공유 · 불러오기"
              >
                <Share2 size={13} />
                <span className="hidden md:inline">공유</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWorkspaceModal(true)}
                className="nav-utility-btn inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                title="작업 데이터 백업 · 복원 · 금지어 사전"
              >
                <Database size={13} />
                <span className="hidden sm:inline">데이터</span>
              </button>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(true)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap border transition-colors ${
                  hasApiKey
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                    : 'nav-utility-btn'
                }`}
                title="Gemini API 키 및 공용 PC 보안 모드 설정"
              >
                {hasApiKey && apiKeyMode === 'session' ? <Lock size={13} /> : <KeyRound size={13} />}
                <span>
                  {hasApiKey ? (apiKeyMode === 'session' ? '세션 연결됨' : 'API 연결됨') : 'API 설정'}
                </span>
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
                onClick={() => setHeaderFolded(true)}
                aria-expanded="true"
                title="상단 바 접기"
                className="nav-utility-btn inline-flex items-center px-2 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <ChevronUp size={14} />
              </button>
            </div>
          </div>
        )}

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
                  onClick={() => setWorkspace(tab.id)}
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
              onClick={() => setHeaderFolded(false)}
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
