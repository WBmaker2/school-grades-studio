import { useCallback, useMemo, useRef, useState } from 'react';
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
import { useWorkspaceStorage } from './hooks/useWorkspaceStorage';
import type { GradeLevel, SubStepState, WorkspaceId } from './types/domain';
import type { ConfirmModalState, GenerationProgress, ToastMessage } from './types/neis';
import { analyzeDuplicates } from './utils/neis';
import { loadSavedApiKey, persistApiKey } from './utils/storage';
import { parseTransferNumbers } from './utils/text';

export function App() {
  const { darkMode, toggleDarkMode } = useTheme();
  const storage = useWorkspaceStorage();
  const { stats: sessionStats, recordUsage } = useSessionStats();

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

  const abortRef = useRef<AbortController | null>(null);
  const startAbortable = useCallback(() => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    return ctrl.signal;
  }, []);
  const clearAbort = useCallback(() => {
    abortRef.current = null;
  }, []);
  const abortActive = useCallback(() => {
    abortRef.current?.abort();
  }, []);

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
      onModelUsage: recordUsage,
    }),
    [apiKey, storage.selectedModel, recordUsage],
  );

  const transferList = useMemo(
    () => parseTransferNumbers(storage.transferNumbers),
    [storage.transferNumbers],
  );

  const subjectAct = useSubjectActions({
    storage,
    config,
    transferList,
    startAbortable,
    clearAbort,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const behaviorAct = useBehaviorActions({
    storage,
    config,
    startAbortable,
    clearAbort,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const creativeAct = useCreativeActions({
    storage,
    config,
    transferList,
    startAbortable,
    clearAbort,
    setProgress,
    setWorkspace,
    setSubStep,
    setToast,
  });
  const toolsAct = useToolsActions({
    storage,
    config,
    startAbortable,
    clearAbort,
    setProgress,
    setToast,
  });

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

  const handleStartDemo = () => {
    storage.createProjectSlot('샘플 체험 (5학년 국어)', buildDemoWorkspaceSnapshot());
    setWorkspace('subject');
    setSubStep({ subject: 'result', behavior: 'result', creative: 'result', tools: 'similar' });
    setToast({
      type: 'info',
      message: '샘플 체험 슬롯을 열었습니다. 금지어 하이라이트·중복 감지·나이스 빠른 복사를 바로 체험해보세요!',
    });
  };

  const navCounts: Record<WorkspaceId, number> = {
    subject: storage.tempSubjectResults.length || storage.subjectResults.length,
    behavior: storage.behaviorBatchResults.length || storage.behaviorResults.length,
    creative: storage.tempCreativeResults.length || storage.creativeResults.length,
    tools: storage.similarSentenceResults.length + storage.cumulativeResults.length,
  };

  return (
    <div className="min-h-dvh transition-colors duration-200 select-text">
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      <ProgressOverlay progress={progress} onAbort={abortActive} />

      {!storage.gradeLevel ? (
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
          <StudioHeader
            gradeLevel={storage.gradeLevel}
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onResetGrade={() => storage.setGradeLevel(null)}
            projectSlots={storage.projectSlots}
            activeSlotId={storage.activeSlotId}
            onSelectSlot={(id) => {
              storage.selectProjectSlot(id);
              setToast({ type: 'info', message: '선택한 과목·프로젝트 슬롯으로 전환했습니다.' });
            }}
            onCreateSlot={(name) => {
              storage.createProjectSlot(name);
              setToast({ type: 'success', message: `'${name}' 슬롯을 새로 만들었습니다.` });
            }}
            onRenameSlot={(id, name) => {
              storage.renameProjectSlot(id, name);
              setToast({ type: 'success', message: `슬롯 이름을 '${name}'(으)로 변경했습니다.` });
            }}
            onDuplicateSlot={(id) => {
              storage.duplicateProjectSlot(id);
              setToast({ type: 'success', message: '현재 슬롯을 복제했습니다.' });
            }}
            onDeleteSlot={(id) =>
              askConfirm('선택한 프로젝트 슬롯을 삭제할까요?', () => {
                storage.deleteProjectSlot(id);
                setToast({ type: 'success', message: '프로젝트 슬롯이 삭제되었습니다.' });
              })
            }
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
            sessionStats={sessionStats}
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
            '현재 슬롯의 교과·행발·창체·문장 도우미 작업 내용이 모두 초기화됩니다. (API 키와 다른 슬롯은 유지됩니다)',
            () => {
              storage.resetAll();
              setShowWorkspaceModal(false);
              setToast({ type: 'success', message: '현재 슬롯 작업 내용이 초기화되었습니다.' });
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
