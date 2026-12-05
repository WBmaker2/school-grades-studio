import { useMemo, useState } from 'react';
import { ProgressOverlay } from './components/common/ProgressOverlay';
import { ToastBanner } from './components/common/ToastBanner';
import { GradeSelectionScreen } from './components/layout/GradeSelectionScreen';
import { StudioHeader } from './components/layout/StudioHeader';
import { StudioMainContent } from './components/layout/StudioMainContent';
import { StudioModals } from './components/modals/StudioModals';
import { useBehaviorActions } from './hooks/useBehaviorActions';
import { useCreativeActions } from './hooks/useCreativeActions';
import { useSubjectActions } from './hooks/useSubjectActions';
import { useTheme } from './hooks/useTheme';
import { useToolsActions } from './hooks/useToolsActions';
import { useWorkspaceStorage } from './hooks/useWorkspaceStorage';
import type { GradeLevel, SubStepState, WorkspaceId } from './types/domain';
import type { ConfirmModalState, GenerationProgress, ToastMessage } from './types/neis';
import { analyzeDuplicates } from './utils/neis';
import { loadSavedApiKey, persistApiKey } from './utils/storage';
import { parseTransferNumbers } from './utils/text';

export function App() {
  const { darkMode, toggleDarkMode } = useTheme();
  const storage = useWorkspaceStorage();

  const [workspace, setWorkspace] = useState<WorkspaceId>('subject');
  const [subStep, setSubStep] = useState<SubStepState>({
    subject: 'setup',
    behavior: 'setup',
    creative: 'setup',
    tools: 'similar',
  });
  const [headerFolded, setHeaderFolded] = useState(false);
  const [apiKey, setApiKey] = useState<string>(() => loadSavedApiKey());
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showOfficerModal, setShowOfficerModal] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [progress, setProgress] = useState<GenerationProgress>({
    active: false,
    label: '',
    current: 0,
    total: 0,
  });
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    isOpen: false,
    message: '',
    onConfirm: null,
  });

  const config = useMemo(
    () => ({
      apiKey,
      model: storage.selectedModel,
      onFallback: (fromModel: string, toModel: string) => {
        setToast({
          type: 'info',
          message: `${fromModel} 사용량 한도 초과로 대체 모델(${toModel})로 자동 전환해 생성합니다.`,
        });
      },
    }),
    [apiKey, storage.selectedModel],
  );
  const transferList = useMemo(
    () => parseTransferNumbers(storage.transferNumbers),
    [storage.transferNumbers],
  );

  const subjectAct = useSubjectActions({
    storage,
    config,
    transferList,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const behaviorAct = useBehaviorActions({
    storage,
    config,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const creativeAct = useCreativeActions({
    storage,
    config,
    transferList,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const toolsAct = useToolsActions({ storage, config, setProgress, setToast });

  const askConfirm = (message: string, onConfirm: () => void) =>
    setConfirmModal({ isOpen: true, message, onConfirm });

  const duplicates = useMemo(
    () => ({
      subject: analyzeDuplicates(
        storage.subjectResults,
        (item, idx) => `${(item.position ?? idx) + 1}번`,
      ),
      tempSubject: analyzeDuplicates(
        storage.tempSubjectResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      creative: analyzeDuplicates(
        storage.creativeResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      tempCreative: analyzeDuplicates(
        storage.tempCreativeResults,
        (item, idx) => `${item.studentNo ?? idx + 1}번`,
      ),
      similar: analyzeDuplicates(storage.similarSentenceResults, (_, idx) => `${idx + 1}번`),
    }),
    [
      storage.subjectResults,
      storage.tempSubjectResults,
      storage.creativeResults,
      storage.tempCreativeResults,
      storage.similarSentenceResults,
    ],
  );

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    persistApiKey(nextKey);
    setToast({
      type: 'success',
      message: nextKey ? 'Gemini API 키가 저장되었습니다.' : '저장된 API 키를 삭제했습니다.',
    });
  };

  const handleSelectGrade = (grade: GradeLevel) => {
    storage.setGradeLevel(grade);
    setToast({ type: 'success', message: `${grade}학년 맞춤 어휘 모드로 설정되었습니다.` });
  };

  const navCounts: Record<WorkspaceId, number> = {
    subject: storage.tempSubjectResults.length || storage.subjectResults.length,
    behavior: storage.behaviorResults.length,
    creative: storage.tempCreativeResults.length || storage.creativeResults.length,
    tools: storage.similarSentenceResults.length + storage.cumulativeResults.length,
  };

  return (
    <div className="min-h-dvh transition-colors duration-200 select-text">
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      <ProgressOverlay progress={progress} />

      {!storage.gradeLevel ? (
        <GradeSelectionScreen
          onSelectGrade={handleSelectGrade}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          hasApiKey={Boolean(apiKey)}
          onOpenApiKey={() => setShowApiKeyModal(true)}
        />
      ) : (
        <>
          <StudioHeader
            gradeLevel={storage.gradeLevel}
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onResetGrade={() => storage.setGradeLevel(null)}
            counts={navCounts}
            darkMode={darkMode}
            onToggleDarkMode={toggleDarkMode}
            hasApiKey={Boolean(apiKey)}
            onOpenApiKey={() => setShowApiKeyModal(true)}
            onOpenWorkspaceModal={() => setShowWorkspaceModal(true)}
            lastSavedAt={storage.lastSavedAt}
            headerFolded={headerFolded}
            onToggleHeaderFold={setHeaderFolded}
          />

          <StudioMainContent
            workspace={workspace}
            subStep={subStep}
            setSubStep={setSubStep}
            storage={storage}
            subjectAct={subjectAct}
            behaviorAct={behaviorAct}
            creativeAct={creativeAct}
            toolsAct={toolsAct}
            duplicates={duplicates}
            setToast={setToast}
            askConfirm={askConfirm}
            onOpenOfficerModal={() => setShowOfficerModal(true)}
          />
        </>
      )}

      <StudioModals
        gradeLevel={storage.gradeLevel}
        apiKey={apiKey}
        selectedModel={storage.selectedModel}
        config={config}
        levelDef={subjectAct.levelDef}
        copiedIds={storage.copiedIds}
        showApiKeyModal={showApiKeyModal}
        showWorkspaceModal={showWorkspaceModal}
        showOfficerModal={showOfficerModal}
        uploadPreview={subjectAct.uploadPreview}
        confirmModal={confirmModal}
        onCloseApiKey={() => setShowApiKeyModal(false)}
        onSelectModel={storage.setSelectedModel}
        onSaveApiKey={handleSaveApiKey}
        onCloseWorkspace={() => setShowWorkspaceModal(false)}
        onExportBackup={() => {
          storage.exportBackup();
          setToast({ type: 'success', message: '작업 백업 파일(.json)을 저장했습니다.' });
        }}
        onImportBackup={async (file) => {
          try {
            await storage.importBackup(file);
            setShowWorkspaceModal(false);
            setToast({ type: 'success', message: '백업 파일에서 작업 내용을 모두 복원했습니다.' });
          } catch {
            setToast({
              type: 'error',
              message: '백업 파일을 읽지 못했습니다. JSON 형식을 확인해주세요.',
            });
          }
        }}
        onResetAll={() =>
          askConfirm(
            '저장된 교과·행발·창체·문장 도구 작업 내용이 모두 초기화됩니다. (API 키는 유지됩니다)',
            () => {
              storage.resetAll();
              setShowWorkspaceModal(false);
              setToast({ type: 'success', message: '모든 작업 내용이 초기화되었습니다.' });
            },
          )
        }
        onCloseOfficer={() => setShowOfficerModal(false)}
        onCopy={toolsAct.handleCopy}
        onNotify={setToast}
        onChangeUploadPreview={subjectAct.setUploadPreview}
        onApplyUploadPreview={subjectAct.applyUploadPreview}
        onCloseConfirm={() => setConfirmModal({ isOpen: false, message: '', onConfirm: null })}
      />
    </div>
  );
}
