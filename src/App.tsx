import { useEffect, useMemo } from 'react';
import { ProgressOverlay } from './components/common/ProgressOverlay';
import { ToastBanner } from './components/common/ToastBanner';
import { GradeSelectionScreen } from './components/layout/GradeSelectionScreen';
import { StudioHeader } from './components/layout/StudioHeader';
import { StudioMainContent } from './components/layout/StudioMainContent';
import { CommandPalette } from './components/modals/CommandPalette';
import { StudioModals } from './components/modals/StudioModals';
import { buildDemoWorkspaceSnapshot } from './data/demoSamples';
import { FALLBACK_MODEL_ID } from './data/models';
import { useSessionStats } from './hooks/useSessionStats';
import { useTheme } from './hooks/useTheme';
import { useToolsActions } from './hooks/useToolsActions';
import { useAuditStore } from './stores/useAuditStore';
import { useSettingsStore } from './stores/useSettingsStore';
import { useUiStore } from './stores/useUiStore';
import { useWorkspaceStore } from './stores/useWorkspaceStore';
import type { GradeLevel } from './types/domain';
import { subscribeTabSync } from './utils/tabSync';

export function App() {
  const { darkMode, toggleDarkMode } = useTheme();
  const { stats: sessionStats, recordUsage } = useSessionStats();

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const selectedModel = useWorkspaceStore((s) => s.selectedModel);
  const storageError = useWorkspaceStore((s) => s.storageError);
  const hydrateFromDb = useWorkspaceStore((s) => s.hydrateFromDb);
  const clearStorageError = useWorkspaceStore((s) => s.clearStorageError);
  const setGradeLevel = useWorkspaceStore((s) => s.setGradeLevel);
  const selectProjectSlot = useWorkspaceStore((s) => s.selectProjectSlot);
  const createProjectSlot = useWorkspaceStore((s) => s.createProjectSlot);

  const apiKey = useSettingsStore((s) => s.apiKey);
  const apiKeyMode = useSettingsStore((s) => s.apiKeyMode);
  const preferredModel = useSettingsStore((s) => s.preferredModel);
  const enableAutoFallback = useSettingsStore((s) => s.enableAutoFallback);
  const fontScale = useSettingsStore((s) => s.fontScale);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);

  const hydrateAuditSession = useAuditStore((s) => s.hydrateAuditSession);
  const enforcePublicPcMode = useAuditStore((s) => s.enforcePublicPcMode);

  const toast = useUiStore((s) => s.toast);
  const progress = useUiStore((s) => s.progress);
  const rateLimitNotice = useUiStore((s) => s.rateLimitNotice);
  const showLanding = useUiStore((s) => s.showLanding);
  const setToast = useUiStore((s) => s.setToast);
  const setRateLimitNotice = useUiStore((s) => s.setRateLimitNotice);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setShowLanding = useUiStore((s) => s.setShowLanding);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setExternalSyncPending = useUiStore((s) => s.setExternalSyncPending);
  const abortActive = useUiStore((s) => s.abortActive);

  // 글자 크기 스케일 DOM 속성 동기화
  useEffect(() => {
    document.documentElement.dataset.fontScale = fontScale;
  }, [fontScale]);

  // 공용 PC 보안 모드 변경 시 검수 세션 임시저장 정책 동기화
  useEffect(() => {
    enforcePublicPcMode(apiKeyMode === 'session');
  }, [apiKeyMode, enforcePublicPcMode]);

  // IndexedDB 하이드레이션, URL 프리셋 해시 감지, 멀티탭 BroadcastChannel 동기화
  useEffect(() => {
    void hydrateFromDb();
    void hydrateSettings();
    void hydrateAuditSession(useSettingsStore.getState().apiKeyMode === 'session');

    const checkPresetHash = () => {
      const m = window.location.hash.match(/#preset=([A-Za-z0-9_-]+)/);
      if (m?.[1]) {
        setShowPresetShareModal(true, m[1]);
      }
    };
    checkPresetHash();
    window.addEventListener('hashchange', checkPresetHash);

    const unsubscribeSync = subscribeTabSync((msg) => {
      if (msg.type === 'settings-updated') {
        void hydrateSettings();
        return;
      }
      const isBusy = useUiStore.getState().progress.active;
      const activeTag = document.activeElement?.tagName;
      const isEditingNow = activeTag === 'TEXTAREA' || activeTag === 'INPUT';
      if (isBusy || isEditingNow) {
        setExternalSyncPending(true);
      } else {
        void hydrateFromDb();
        setToast({ type: 'info', message: '다른 탭에서 저장된 최신 작업을 자동 동기화했습니다.' });
      }
    });

    return () => {
      window.removeEventListener('hashchange', checkPresetHash);
      unsubscribeSync();
    };
  }, [
    hydrateAuditSession,
    hydrateFromDb,
    hydrateSettings,
    setShowPresetShareModal,
    setExternalSyncPending,
    setToast,
  ]);

  // 브라우저 저장 공간 오류 시 즉시 토스트 경고
  useEffect(() => {
    if (!storageError) return;
    setToast({ type: 'error', message: storageError });
    clearStorageError();
  }, [storageError, setToast, clearStorageError]);

  const config = useMemo(
    () => ({
      apiKey,
      model: preferredModel || selectedModel,
      fallbackModel: FALLBACK_MODEL_ID,
      enableAutoFallback,
      onModelUsage: recordUsage,
      onRateLimitWait: (secondsLeft: number, reason: 'rpm' | 'cooldown') =>
        setRateLimitNotice(secondsLeft > 0 ? { secondsLeft, reason } : null),
      onFallback: (fromModel: string, toModel: string) =>
        setToast({
          type: 'info',
          message: `${fromModel} 한도 초과로 보조 모델(${toModel})로 자동 전환했습니다.`,
        }),
    }),
    [
      apiKey,
      preferredModel,
      selectedModel,
      enableAutoFallback,
      recordUsage,
      setRateLimitNotice,
      setToast,
    ],
  );

  const toolsAct = useToolsActions({ config });

  const handleSelectGrade = (grade: GradeLevel) => {
    setGradeLevel(grade);
    setShowLanding(false);
    setToast({ type: 'success', message: `${grade}학년 맞춤 어휘 모드로 설정되었습니다.` });
  };

  const handleStartDemo = () => {
    createProjectSlot('샘플 체험 (5학년 국어)', buildDemoWorkspaceSnapshot());
    setWorkspace('subject');
    setSubStep({ subject: 'result', behavior: 'result', creative: 'result', tools: 'similar' });
    setShowLanding(false);
    setToast({
      type: 'info',
      message:
        '샘플 체험 슬롯을 열었습니다. 금지어 팝오버·품질 코칭·나이스 미니 복사 창을 바로 체험해보세요!',
    });
  };

  const handleStartAudit = () => {
    if (!gradeLevel) {
      setGradeLevel(5);
    }
    setWorkspace('audit');
    setShowLanding(false);
  };

  const handleResumeSlot = (slotId: string) => {
    selectProjectSlot(slotId);
    setShowLanding(false);
  };

  const handleGoHome = () => {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setShowLanding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isLanding = !gradeLevel || showLanding;

  return (
    <div className="min-h-dvh transition-colors duration-200 select-text">
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      <ProgressOverlay
        progress={progress}
        rateLimitNotice={rateLimitNotice}
        onAbort={abortActive}
      />

      {isLanding ? (
        <GradeSelectionScreen
          onSelectGrade={handleSelectGrade}
          onStartDemo={handleStartDemo}
          onStartAudit={handleStartAudit}
          onResumeSlot={handleResumeSlot}
          onGoHome={handleGoHome}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          hasApiKey={Boolean(apiKey)}
          onOpenApiKey={() => setShowApiKeyModal(true)}
        />
      ) : (
        <>
          <StudioHeader darkMode={darkMode} onToggleDarkMode={toggleDarkMode} />
          <StudioMainContent config={config} toolsAct={toolsAct} sessionStats={sessionStats} />
        </>
      )}

      <CommandPalette darkMode={darkMode} onToggleDarkMode={toggleDarkMode} />
      <StudioModals config={config} onCopy={toolsAct.handleCopy} />
    </div>
  );
}
