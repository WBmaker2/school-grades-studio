import { lazy, Suspense } from 'react';
import type { GeminiRequestConfig } from '../../services/geminiClient';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import { ApiKeyModal } from './ApiKeyModal';
import { ConfirmModal } from './ConfirmModal';
import { PiiWarningModal } from './PiiWarningModal';

const CustomRulesModal = lazy(() =>
  import('./CustomRulesModal').then((m) => ({ default: m.CustomRulesModal })),
);
const ChangelogModal = lazy(() =>
  import('./ChangelogModal').then((m) => ({ default: m.ChangelogModal })),
);
const OfficerEvalModal = lazy(() =>
  import('./OfficerEvalModal').then((m) => ({ default: m.OfficerEvalModal })),
);
const PresetShareModal = lazy(() =>
  import('./PresetShareModal').then((m) => ({ default: m.PresetShareModal })),
);
const WorkspaceModal = lazy(() =>
  import('./WorkspaceModal').then((m) => ({ default: m.WorkspaceModal })),
);

interface StudioModalsProps {
  config: GeminiRequestConfig;
  onCopy: (text: string, trackId?: string) => void;
}

export function StudioModals({ config, onCopy }: StudioModalsProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);
  const exportBackup = useWorkspaceStore((s) => s.exportBackup);
  const exportAllBackup = useWorkspaceStore((s) => s.exportAllBackup);
  const importBackup = useWorkspaceStore((s) => s.importBackup);
  const resetAll = useWorkspaceStore((s) => s.resetAll);

  const apiKey = useSettingsStore((s) => s.apiKey);
  const apiKeyMode = useSettingsStore((s) => s.apiKeyMode);
  const preferredModel = useSettingsStore((s) => s.preferredModel);
  const enableAutoFallback = useSettingsStore((s) => s.enableAutoFallback);
  const saveApiKey = useSettingsStore((s) => s.saveApiKey);
  const setPreferredModel = useSettingsStore((s) => s.setPreferredModel);
  const setEnableAutoFallback = useSettingsStore((s) => s.setEnableAutoFallback);

  const showApiKeyModal = useUiStore((s) => s.showApiKeyModal);
  const showWorkspaceModal = useUiStore((s) => s.showWorkspaceModal);
  const showOfficerModal = useUiStore((s) => s.showOfficerModal);
  const showCustomRulesModal = useUiStore((s) => s.showCustomRulesModal);
  const showPresetShareModal = useUiStore((s) => s.showPresetShareModal);
  const showChangelogModal = useUiStore((s) => s.showChangelogModal);
  const confirmModal = useUiStore((s) => s.confirmModal);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowWorkspaceModal = useUiStore((s) => s.setShowWorkspaceModal);
  const setShowOfficerModal = useUiStore((s) => s.setShowOfficerModal);
  const setShowCustomRulesModal = useUiStore((s) => s.setShowCustomRulesModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setShowChangelogModal = useUiStore((s) => s.setShowChangelogModal);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);
  const closeConfirm = useUiStore((s) => s.closeConfirm);

  return (
    <>
      <Suspense fallback={null}>
        {gradeLevel && showOfficerModal && (
          <OfficerEvalModal
            open={showOfficerModal}
            onClose={() => setShowOfficerModal(false)}
            config={config}
            gradeLevel={gradeLevel}
            copiedIds={copiedIds}
            onCopy={onCopy}
            onNotify={setToast}
          />
        )}
        {gradeLevel && showWorkspaceModal && (
          <WorkspaceModal
            open={showWorkspaceModal}
            onClose={() => setShowWorkspaceModal(false)}
            onExportBackup={() => {
              exportBackup();
              setToast({ type: 'success', message: '현재 슬롯 백업 파일(.json)을 저장했습니다.' });
            }}
            onExportAllBackup={() => {
              exportAllBackup();
              setToast({ type: 'success', message: '전체 슬롯 일괄 백업 파일(.json)을 저장했습니다.' });
            }}
            onImportBackup={async (file) => {
              try {
                const kind = await importBackup(file);
                setShowWorkspaceModal(false);
                setToast({
                  type: 'success',
                  message:
                    kind === 'all-slots'
                      ? '전체 프로젝트 슬롯을 백업 파일에서 복원했습니다.'
                      : '백업 파일에서 현재 슬롯 작업 내용을 복원했습니다.',
                });
              } catch {
                setToast({
                  type: 'error',
                  message: '백업 파일을 읽지 못했습니다. JSON 형식을 확인해주세요.',
                });
              }
            }}
            onOpenPresetShare={() => setShowPresetShareModal(true)}
            onOpenCustomRules={() => setShowCustomRulesModal(true)}
            onResetAll={() =>
              askConfirm(
                '현재 슬롯의 교과·행발·창체·문장 도우미 작업 내용이 모두 초기화됩니다. (API 키와 다른 슬롯은 유지됩니다)',
                () => {
                  resetAll();
                  setShowWorkspaceModal(false);
                  setToast({ type: 'success', message: '현재 슬롯 작업 내용이 초기화되었습니다.' });
                },
              )
            }
          />
        )}
        {showCustomRulesModal && (
          <CustomRulesModal
            open={showCustomRulesModal}
            onClose={() => setShowCustomRulesModal(false)}
          />
        )}
        {showPresetShareModal && <PresetShareModal />}
        {showChangelogModal && (
          <ChangelogModal
            open={showChangelogModal}
            onClose={() => setShowChangelogModal(false)}
          />
        )}
      </Suspense>

      <PiiWarningModal />
      <ConfirmModal modal={confirmModal} onClose={closeConfirm} />

      <ApiKeyModal
        open={showApiKeyModal}
        onClose={() => setShowApiKeyModal(false)}
        apiKey={apiKey}
        storageMode={apiKeyMode}
        preferredModel={preferredModel}
        enableAutoFallback={enableAutoFallback}
        onChangeModelSettings={(nextModel, nextFallback) => {
          setPreferredModel(nextModel);
          setEnableAutoFallback(nextFallback);
        }}
        onSaveKey={(nextKey, nextMode) => {
          saveApiKey(nextKey, nextMode);
          setToast({
            type: 'success',
            message: nextKey
              ? nextMode === 'session'
                ? 'Gemini API 키가 공용 PC 보안 모드(세션 전용)로 저장되었습니다.'
                : nextMode === 'tab'
                  ? 'Gemini API 키를 저장했습니다. 창을 닫으면 자동으로 지워집니다.'
                  : 'Gemini API 키가 이 브라우저에 저장되었습니다.'
              : '저장된 API 키를 삭제했습니다.',
          });
        }}
      />
    </>
  );
}
