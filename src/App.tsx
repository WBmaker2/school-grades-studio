import { useEffect, useMemo } from 'react';
import { ProgressOverlay } from './components/common/ProgressOverlay';
import { ToastBanner } from './components/common/ToastBanner';
import { GradeSelectionScreen } from './components/layout/GradeSelectionScreen';
import { StudioHeader } from './components/layout/StudioHeader';
import { StudioMainContent } from './components/layout/StudioMainContent';
import { StudioModals } from './components/modals/StudioModals';
import { buildDemoWorkspaceSnapshot } from './data/demoSamples';
import { useBehaviorActions } from './hooks/useBehaviorActions';
import { useCreativeActions } from './hooks/useCreativeActions';
import { useSessionStats } from './hooks/useSessionStats';
import { useSubjectActions } from './hooks/useSubjectActions';
import { useTheme } from './hooks/useTheme';
import { useToolsActions } from './hooks/useToolsActions';
import { useSettingsStore } from './stores/useSettingsStore';
import { useUiStore } from './stores/useUiStore';
import { useWorkspaceStore } from './stores/useWorkspaceStore';
import type { GradeLevel } from './types/domain';
import { analyzeDuplicates } from './utils/neis';
import { parseTransferNumbers } from './utils/text';

export function App() {
  const { darkMode, toggleDarkMode } = useTheme();
  const { stats: sessionStats, recordUsage } = useSessionStats();

  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const selectedModel = useWorkspaceStore((s) => s.selectedModel);
  const transferNumbers = useWorkspaceStore((s) => s.transferNumbers);
  const subjectResults = useWorkspaceStore((s) => s.subjectResults);
  const tempSubjectResults = useWorkspaceStore((s) => s.tempSubjectResults);
  const creativeResults = useWorkspaceStore((s) => s.creativeResults);
  const tempCreativeResults = useWorkspaceStore((s) => s.tempCreativeResults);
  const similarSentenceResults = useWorkspaceStore((s) => s.similarSentenceResults);
  const storageError = useWorkspaceStore((s) => s.storageError);
  const hydrateFromDb = useWorkspaceStore((s) => s.hydrateFromDb);
  const clearStorageError = useWorkspaceStore((s) => s.clearStorageError);
  const setGradeLevel = useWorkspaceStore((s) => s.setGradeLevel);
  const createProjectSlot = useWorkspaceStore((s) => s.createProjectSlot);

  const apiKey = useSettingsStore((s) => s.apiKey);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);

  const toast = useUiStore((s) => s.toast);
  const progress = useUiStore((s) => s.progress);
  const setToast = useUiStore((s) => s.setToast);
  const setWorkspace = useUiStore((s) => s.setWorkspace);
  const setSubStep = useUiStore((s) => s.setSubStep);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const abortActive = useUiStore((s) => s.abortActive);

  // IndexedDB 하이드레이션 및 공유 프리셋 URL 해시(#preset=...) 자동 감지
  useEffect(() => {
    void hydrateFromDb();
    void hydrateSettings();

    const checkPresetHash = () => {
      const m = window.location.hash.match(/#preset=([A-Za-z0-9_-]+)/);
      if (m?.[1]) {
        setShowPresetShareModal(true, m[1]);
      }
    };
    checkPresetHash();
    window.addEventListener('hashchange', checkPresetHash);
    return () => window.removeEventListener('hashchange', checkPresetHash);
  }, [hydrateFromDb, hydrateSettings, setShowPresetShareModal]);

  // 브라우저 저장 공간 오류 시 즉시 토스트 경고
  useEffect(() => {
    if (!storageError) return;
    setToast({ type: 'error', message: storageError });
    clearStorageError();
  }, [storageError, setToast, clearStorageError]);

  const config = useMemo(
    () => ({
      apiKey,
      model: selectedModel,
      onModelUsage: recordUsage,
    }),
    [apiKey, selectedModel, recordUsage],
  );

  const transferList = useMemo(() => parseTransferNumbers(transferNumbers), [transferNumbers]);

  const subjectAct = useSubjectActions({ config, transferList });
  const behaviorAct = useBehaviorActions({ config });
  const creativeAct = useCreativeActions({ config, transferList });
  const toolsAct = useToolsActions({ config });

  const duplicates = useMemo(
    () => ({
      subject: analyzeDuplicates(
        subjectResults,
        (item, idx) => `${(item.position ?? idx) + 1}번`,
      ),
      tempSubject: analyzeDuplicates(
        tempSubjectResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      creative: analyzeDuplicates(
        creativeResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      tempCreative: analyzeDuplicates(
        tempCreativeResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      similar: analyzeDuplicates(similarSentenceResults, (_, idx) => `${idx + 1}번`),
    }),
    [
      subjectResults,
      tempSubjectResults,
      creativeResults,
      tempCreativeResults,
      similarSentenceResults,
    ],
  );

  const handleSelectGrade = (grade: GradeLevel) => {
    setGradeLevel(grade);
    setToast({ type: 'success', message: `${grade}학년 맞춤 어휘 모드로 설정되었습니다.` });
  };

  const handleStartDemo = () => {
    createProjectSlot('샘플 체험 (5학년 국어)', buildDemoWorkspaceSnapshot());
    setWorkspace('subject');
    setSubStep({ subject: 'result', behavior: 'result', creative: 'result', tools: 'similar' });
    setToast({
      type: 'info',
      message:
        '샘플 체험 슬롯을 열었습니다. 금지어 하이라이트·중복 감지·나이스 미니 복사 창을 바로 체험해보세요!',
    });
  };

  return (
    <div className="min-h-dvh transition-colors duration-200 select-text">
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      <ProgressOverlay progress={progress} onAbort={abortActive} />

      {!gradeLevel ? (
        <GradeSelectionScreen
          onSelectGrade={handleSelectGrade}
          onStartDemo={handleStartDemo}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          hasApiKey={Boolean(apiKey)}
          onOpenApiKey={() => setShowApiKeyModal(true)}
        />
      ) : (
        <>
          <StudioHeader darkMode={darkMode} onToggleDarkMode={toggleDarkMode} />
          <StudioMainContent
            subjectAct={subjectAct}
            behaviorAct={behaviorAct}
            creativeAct={creativeAct}
            toolsAct={toolsAct}
            sessionStats={sessionStats}
            duplicates={duplicates}
          />
        </>
      )}

      <StudioModals
        config={config}
        levelDef={subjectAct.levelDef}
        uploadPreview={subjectAct.uploadPreview}
        onCopy={toolsAct.handleCopy}
        onChangeUploadPreview={subjectAct.setUploadPreview}
        onApplyUploadPreview={subjectAct.applyUploadPreview}
      />
    </div>
  );
}
