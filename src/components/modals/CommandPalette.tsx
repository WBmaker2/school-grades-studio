import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Command,
  Compass,
  Database,
  FileCheck2,
  FolderKanban,
  Heart,
  History,
  KeyRound,
  Layers,
  Moon,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  Sun,
  Type,
  X,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import { matchKoreanQuery } from '../../utils/hangulSearch';
import { ModalDialog } from '../common/ModalDialog';

interface CommandAction {
  id: string;
  group: '워크스페이스 이동' | '프로젝트 슬롯' | '도구 · 설정' | '화면 보기';
  label: string;
  keywords: string;
  icon: typeof BookOpen;
  run: () => void;
}

interface CommandPaletteProps {
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function CommandPalette({ darkMode, onToggleDarkMode }: CommandPaletteProps) {
  const open = useUiStore((s) => s.showCommandPalette);
  const setOpen = useUiStore((s) => s.setShowCommandPalette);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setShowLanding = useUiStore((s) => s.setShowLanding);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowWorkspaceModal = useUiStore((s) => s.setShowWorkspaceModal);
  const setShowCustomRulesModal = useUiStore((s) => s.setShowCustomRulesModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setShowChangelogModal = useUiStore((s) => s.setShowChangelogModal);
  const setHeaderFolded = useUiStore((s) => s.setHeaderFolded);
  const headerFolded = useUiStore((s) => s.headerFolded);
  const setToast = useUiStore((s) => s.setToast);

  const slots = useWorkspaceStore((s) => s.store.slots);
  const activeSlotId = useWorkspaceStore((s) => s.store.activeSlotId);
  const selectProjectSlot = useWorkspaceStore((s) => s.selectProjectSlot);

  const fontScale = useSettingsStore((s) => s.fontScale);
  const toggleFontScale = useSettingsStore((s) => s.toggleFontScale);
  const coachEnabled = useSettingsStore((s) => s.coachEnabled);
  const toggleCoachEnabled = useSettingsStore((s) => s.toggleCoachEnabled);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUiStore.getState().showCommandPalette);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const base: CommandAction[] = [
      {
        id: 'nav-subject',
        group: '워크스페이스 이동',
        label: '교과평가 스튜디오로 이동',
        keywords: '교과평가 세특 성취기준 subject',
        icon: BookOpen,
        run: () => setWorkspace('subject'),
      },
      {
        id: 'nav-behavior',
        group: '워크스페이스 이동',
        label: '행동발달 (단일·종합의견) 이동',
        keywords: '행동발달 행발 종합의견 behavior',
        icon: Heart,
        run: () => {
          setWorkspace('behavior');
          setSubStep((p) => ({ ...p, behavior: 'setup' }));
        },
      },
      {
        id: 'nav-behavior-batch',
        group: '워크스페이스 이동',
        label: '행동발달 학급 일괄(표) 이동',
        keywords: '행동발달 일괄 표 엑셀 붙여넣기 batch',
        icon: Heart,
        run: () => {
          setWorkspace('behavior');
          setSubStep((p) => ({ ...p, behavior: 'batch' }));
        },
      },
      {
        id: 'nav-creative',
        group: '워크스페이스 이동',
        label: '창의적 체험활동으로 이동',
        keywords: '창의체험 창체 자율 동아리 봉사 진로 creative',
        icon: Compass,
        run: () => setWorkspace('creative'),
      },
      {
        id: 'nav-tools-similar',
        group: '워크스페이스 이동',
        label: '문장 도우미 · 유사 표현 다변화',
        keywords: '유사문장 다변화 문장 도우미 tools',
        icon: Layers,
        run: () => {
          setWorkspace('tools');
          setSubStep((p) => ({ ...p, tools: 'similar' }));
        },
      },
      {
        id: 'nav-tools-cum',
        group: '워크스페이스 이동',
        label: '문장 도우미 · 누가기록 나누기',
        keywords: '누가기록 세분화 관찰 기록',
        icon: Layers,
        run: () => {
          setWorkspace('tools');
          setSubStep((p) => ({ ...p, tools: 'cumulative' }));
        },
      },
      {
        id: 'nav-audit',
        group: '워크스페이스 이동',
        label: 'NEIS 종합일람표 오류·문법·띄어쓰기 검수',
        keywords: '종합일람표 일람표 검수 오류 문법 맞춤법 띄어쓰기 2칸 공백 audit pdf 엑셀',
        icon: FileCheck2,
        run: () => setWorkspace('audit'),
      },
      {
        id: 'tool-preset',
        group: '도구 · 설정',
        label: '동학년 협업 프리셋 공유 · 불러오기',
        keywords: '동학년 공유 프리셋 링크 코드 share',
        icon: Share2,
        run: () => setShowPresetShareModal(true),
      },
      {
        id: 'tool-rules',
        group: '도구 · 설정',
        label: '학교·교사 커스텀 금지어 사전 열기',
        keywords: '금지어 유의어 사전 검수 neis rules',
        icon: ShieldAlert,
        run: () => setShowCustomRulesModal(true),
      },
      {
        id: 'tool-backup',
        group: '도구 · 설정',
        label: '작업 데이터 백업 · 복원 · 저장소 현황',
        keywords: '백업 복원 json 저장소 초기화 data',
        icon: Database,
        run: () => setShowWorkspaceModal(true),
      },
      {
        id: 'tool-apikey',
        group: '도구 · 설정',
        label: 'Gemini API 키 · 공용 PC 보안 모드 설정',
        keywords: 'api 키 설정 연결 테스트 공용 세션',
        icon: KeyRound,
        run: () => setShowApiKeyModal(true),
      },
      {
        id: 'tool-changelog',
        group: '도구 · 설정',
        label: '업데이트 내역 보기',
        keywords: '업데이트 내역 변경 히스토리 버전 changelog release',
        icon: History,
        run: () => setShowChangelogModal(true),
      },
      {
        id: 'view-font',
        group: '화면 보기',
        label: `글자 크기 전환 (현재: ${fontScale === 'large' ? '크게' : '보통'})`,
        keywords: '글자 크기 폰트 확대 가독성 font',
        icon: Type,
        run: () => {
          toggleFontScale();
          setToast({
            type: 'info',
            message: `검수 본문 글자 크기를 '${fontScale === 'large' ? '보통' : '크게'}' 모드로 전환했습니다.`,
          });
        },
      },
      {
        id: 'view-coach',
        group: '화면 보기',
        label: `AI 품질 코칭 배지 ${coachEnabled ? '숨기기' : '켜기'}`,
        keywords: '품질 코칭 점수 구체화 coach',
        icon: Sparkles,
        run: () => {
          toggleCoachEnabled();
          setToast({
            type: 'info',
            message: `생기부 품질 코칭 배지를 ${coachEnabled ? '숨겼습니다.' : '켰습니다.'}`,
          });
        },
      },
      {
        id: 'view-theme',
        group: '화면 보기',
        label: darkMode ? '라이트 모드(웜 페이퍼)로 전환' : '다크 모드로 전환',
        keywords: '다크 라이트 테마 화면 모드 theme dark light',
        icon: darkMode ? Sun : Moon,
        run: onToggleDarkMode,
      },
      {
        id: 'view-header',
        group: '화면 보기',
        label: headerFolded ? '상단 헤더 펼치기' : '상단 헤더 접기 (작업 영역 확대)',
        keywords: '헤더 접기 펼치기 전체화면',
        icon: Command,
        run: () => setHeaderFolded(!headerFolded),
      },
    ];

    const slotActions: CommandAction[] = slots.map((slot) => ({
      id: `slot-${slot.id}`,
      group: '프로젝트 슬롯',
      label: `슬롯 전환: ${slot.name}${slot.id === activeSlotId ? ' (현재)' : ''}`,
      keywords: `슬롯 프로젝트 전환 ${slot.name}`,
      icon: FolderKanban,
      run: () => {
        selectProjectSlot(slot.id);
        if (slot.snapshot?.gradeLevel) setShowLanding(false);
        setToast({ type: 'info', message: `'${slot.name}' 슬롯으로 전환했습니다.` });
      },
    }));

    return [...base, ...slotActions];
  }, [
    slots,
    activeSlotId,
    fontScale,
    coachEnabled,
    darkMode,
    headerFolded,
    setWorkspace,
    setSubStep,
    setShowLanding,
    setShowPresetShareModal,
    setShowCustomRulesModal,
    setShowWorkspaceModal,
    setShowApiKeyModal,
    setShowChangelogModal,
    toggleFontScale,
    toggleCoachEnabled,
    onToggleDarkMode,
    setHeaderFolded,
    selectProjectSlot,
    setToast,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return actions;
    return actions.filter(
      (a) => matchKoreanQuery(a.label, q) || matchKoreanQuery(a.keywords, q),
    );
  }, [actions, query]);

  const clampedIdx = Math.min(selectedIndex, Math.max(0, filtered.length - 1));

  const execute = (action: CommandAction) => {
    setOpen(false);
    action.run();
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      titleId="command-palette-title"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            ref={inputRef}
            id="command-palette-title"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((p) => Math.min(filtered.length - 1, p + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((p) => Math.max(0, p - 1));
              } else if (e.key === 'Enter' && filtered[clampedIdx]) {
                e.preventDefault();
                execute(filtered[clampedIdx]);
              }
            }}
            placeholder="명령·슬롯·도구 검색 (초성 지원: ㄱㅈ 금지어, ㄱㅇ 공유, ㅎㅂ 행발)"
            aria-label="빠른 명령 검색"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none border-none shadow-none focus:shadow-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="닫기"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-1 pr-0.5">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">일치하는 명령이 없습니다.</p>
          ) : (
            filtered.map((action, idx) => {
              const Icon = action.icon;
              const active = idx === clampedIdx;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(action)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white font-bold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon size={14} className="flex-shrink-0 opacity-85" />
                    <span className="truncate">{action.label}</span>
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded flex-shrink-0 ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {action.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-700">
          <span>↑↓ 이동 · Enter 실행 · Esc 닫기</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </div>
    </ModalDialog>
  );
}
