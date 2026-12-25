import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Command,
  Compass,
  Database,
  FileCheck2,
  Heart,
  History,
  KeyRound,
  Layers,
  Lock,
  Moon,
  MoreHorizontal,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sun,
  Type,
} from 'lucide-react';
import { useAuditStore } from '../../stores/useAuditStore';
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
    activeClass: 'bg-indigo-700 text-white dark:bg-indigo-600 shadow-xs',
  },
  {
    id: 'behavior',
    label: '행동발달',
    shortLabel: '행발',
    icon: Heart,
    activeClass: 'bg-emerald-700 text-white dark:bg-emerald-600 shadow-xs',
  },
  {
    id: 'creative',
    label: '창의체험',
    shortLabel: '창체',
    icon: Compass,
    activeClass: 'bg-rose-600 text-white shadow-xs',
  },
  {
    id: 'tools',
    label: '문장 도우미',
    shortLabel: '도우미',
    icon: Layers,
    activeClass: 'bg-violet-700 text-white dark:bg-violet-600 shadow-xs',
  },
  {
    id: 'audit',
    label: '종합일람표 검수',
    shortLabel: '일람표',
    icon: FileCheck2,
    activeClass: 'bg-teal-700 text-white dark:bg-teal-600 shadow-xs',
  },
];

export function StudioHeader({ darkMode, onToggleDarkMode }: StudioHeaderProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const store = useWorkspaceStore((s) => s.store);
  const lastSavedAt = useWorkspaceStore((s) => s.lastSavedAt);
  const syncActiveSlot = useWorkspaceStore((s) => s.syncActiveSlot);
  const selectProjectSlot = useWorkspaceStore((s) => s.selectProjectSlot);
  const createProjectSlot = useWorkspaceStore((s) => s.createProjectSlot);
  const renameProjectSlot = useWorkspaceStore((s) => s.renameProjectSlot);
  const duplicateProjectSlot = useWorkspaceStore((s) => s.duplicateProjectSlot);
  const deleteProjectSlot = useWorkspaceStore((s) => s.deleteProjectSlot);
  const hydrateFromDb = useWorkspaceStore((s) => s.hydrateFromDb);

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
  const auditCount = useAuditStore(
    (s) => s.issues.filter((i) => i.status === 'open').length,
  );

  const apiKey = useSettingsStore((s) => s.apiKey);
  const apiKeyMode = useSettingsStore((s) => s.apiKeyMode);
  const fontScale = useSettingsStore((s) => s.fontScale);
  const customRulesCount = useSettingsStore((s) => s.customRules.length);
  const toggleFontScale = useSettingsStore((s) => s.toggleFontScale);

  const workspace = useUiStore((s) => s.workspace);
  const headerFolded = useUiStore((s) => s.headerFolded);
  const externalSyncPending = useUiStore((s) => s.externalSyncPending);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setShowLanding = useUiStore((s) => s.setShowLanding);
  const setHeaderFolded = useUiStore((s) => s.setHeaderFolded);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowWorkspaceModal = useUiStore((s) => s.setShowWorkspaceModal);
  const setShowCustomRulesModal = useUiStore((s) => s.setShowCustomRulesModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setShowCommandPalette = useUiStore((s) => s.setShowCommandPalette);
  const setShowChangelogModal = useUiStore((s) => s.setShowChangelogModal);
  const setExternalSyncPending = useUiStore((s) => s.setExternalSyncPending);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);

  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [toolsMenuOpen]);

  const projectSlots: ProjectSlotMeta[] = useMemo(
    () => store.slots.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
    [store.slots],
  );

  const counts: Record<WorkspaceId, number> = {
    subject: subjectCount,
    behavior: behaviorCount,
    creative: creativeCount,
    tools: toolsCount,
    audit: auditCount,
  };

  const goToLanding = () => {
    setToolsMenuOpen(false);
    syncActiveSlot();
    setShowLanding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!gradeLevel) return null;
  const hasApiKey = Boolean(apiKey);

  return (
    <header className="studio-header border-b sticky top-0 z-50 backdrop-blur-md transition-colors duration-200">
      <div
        className={`max-w-7xl mx-auto px-3 sm:px-5 flex flex-col gap-2 ${
          headerFolded ? 'py-2' : 'pt-2.5 pb-2.5'
        }`}
      >
        {!headerFolded && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            {/* 좌측: 통합 브레드크럼 (로고 / 학년 / 슬롯) */}
            <div className="flex items-center gap-1 sm:gap-2 flex-1 min-w-0 overflow-hidden">
              <button
                type="button"
                onClick={goToLanding}
                className="flex items-center gap-1.5 hover:opacity-85 transition-opacity cursor-pointer flex-shrink-0"
                title="생기부 스튜디오 랜딩 페이지로 이동"
                aria-label="생기부 스튜디오 랜딩 페이지로 이동"
              >
                <VibehongLogo size="sm" />
              </button>
              <span className="text-slate-300 dark:text-slate-700 select-none flex-shrink-0">/</span>
              <button
                type="button"
                onClick={goToLanding}
                className="px-1.5 sm:px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-[11px] sm:text-xs font-extrabold hover:bg-slate-300/70 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap flex-shrink-0 tabular-nums"
                title="클릭하여 학년군 변경"
              >
                {gradeLevel}학년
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
                <span className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 tabular-nums whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>저장 {lastSavedAt}</span>
                </span>
              )}
            </div>

            {/* 우측: 경량화된 유틸리티 (⌘K · 글자크기 · 도구메뉴 · API · 테마 · 접기) */}
            <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setShowCommandPalette(true)}
                className="nav-utility-btn hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                title="빠른 명령 검색 (Cmd/Ctrl + K)"
              >
                <Command size={13} />
                <span className="hidden lg:inline">빠른 실행</span>
                <kbd className="hidden sm:inline text-[10px] font-mono text-slate-400">⌘K</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleFontScale();
                  setToast({
                    type: 'info',
                    message: `검수 본문 글자 크기를 '${fontScale === 'large' ? '보통' : '크게'}'로 변경했습니다.`,
                  });
                }}
                aria-pressed={fontScale === 'large'}
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                  fontScale === 'large'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700'
                    : 'nav-utility-btn'
                }`}
                title="검수 본문 글자 크기 전환 (보통 ↔ 크게)"
              >
                <Type size={13} />
                <span className="hidden md:inline">{fontScale === 'large' ? '크게' : '보통'}</span>
              </button>

              <div ref={toolsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setToolsMenuOpen((v) => !v)}
                  aria-expanded={toolsMenuOpen}
                  className="nav-utility-btn inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  title="동학년 공유 · 백업/복원 · 커스텀 금지어 사전"
                >
                  <MoreHorizontal size={14} />
                  <span className="hidden sm:inline">도구</span>
                </button>
                {toolsMenuOpen && (
                  <div className="surface-card absolute right-0 mt-2 w-56 rounded-2xl border shadow-xl p-1.5 space-y-0.5 z-[90] animate-fadeIn text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowCommandPalette(true);
                      }}
                      className="sm:hidden w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Command size={14} className="text-slate-500" />
                      <span>빠른 명령 검색</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        toggleFontScale();
                        setToast({
                          type: 'info',
                          message: `검수 본문 글자 크기를 '${fontScale === 'large' ? '보통' : '크게'}'로 변경했습니다.`,
                        });
                      }}
                      className="sm:hidden w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Type size={14} className="text-indigo-500" />
                        <span>글자 크기 전환</span>
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        {fontScale === 'large' ? '크게' : '보통'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowPresetShareModal(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Share2 size={14} className="text-indigo-500" />
                      <span>동학년 프리셋 공유</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowWorkspaceModal(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Database size={14} className="text-emerald-600" />
                      <span>데이터 백업 · 복원</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowCustomRulesModal(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <ShieldAlert size={14} className="text-amber-500" />
                        <span>커스텀 금지어 사전</span>
                      </span>
                      {customRulesCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 tabular-nums">
                          {customRulesCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowChangelogModal(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <History size={14} className="text-sky-500" />
                      <span>업데이트 내역</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowApiKeyModal(true)}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap border transition-colors ${
                  hasApiKey
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                    : 'nav-utility-btn'
                }`}
                title="Gemini API 키 및 공용 PC 보안 모드 설정"
                aria-label="Gemini API 키 및 공용 PC 보안 모드 설정"
              >
                {hasApiKey && apiKeyMode === 'session' ? <Lock size={13} /> : <KeyRound size={13} />}
                <span className="hidden sm:inline">
                  {hasApiKey ? (apiKeyMode === 'session' ? '세션 키' : 'API 연결') : 'API 설정'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-pressed={darkMode}
                className="nav-utility-btn inline-flex items-center px-2 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                title={darkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
              >
                {darkMode ? <Sun size={14} /> : <Moon size={14} />}
              </button>

              <button
                type="button"
                onClick={() => setHeaderFolded(true)}
                aria-expanded="true"
                title="상단 바 접기"
                className="nav-utility-btn hidden sm:inline-flex items-center px-2 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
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
            className="grid grid-cols-5 sm:flex flex-1 min-w-0 items-center gap-1 sm:gap-1.5"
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
                  className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-2 rounded-xl text-[11px] sm:text-[13px] font-bold transition-all whitespace-nowrap cursor-pointer min-w-0 ${
                    isActive
                      ? tab.activeClass
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Icon size={13} className="flex-shrink-0 hidden min-[410px]:inline sm:inline" />
                  <span className="sm:hidden truncate">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {count > 0 && (
                    <span
                      className={`text-[10px] font-extrabold px-1 sm:px-1.5 py-0.5 rounded-full tabular-nums flex-shrink-0 ${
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

        {externalSyncPending && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-100 animate-fadeIn">
            <span className="font-semibold">
              다른 브라우저 탭에서 최신 작업이 저장되었습니다.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await hydrateFromDb();
                  setExternalSyncPending(false);
                  setToast({ type: 'success', message: '다른 탭의 최신 작업 내용을 반영했습니다.' });
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>최신 내용 불러오기</span>
              </button>
              <button
                type="button"
                onClick={() => setExternalSyncPending(false)}
                className="px-2 py-1 rounded-lg text-amber-700 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
              >
                무시
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
