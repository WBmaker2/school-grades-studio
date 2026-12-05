import type { GeminiRequestConfig } from '../../services/geminiClient';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useWorkspaceStore } from '../../stores/useWorkspaceStore';
import type { LevelDef } from '../../types/domain';
import type { UploadPreviewState } from '../../types/neis';
import { ApiKeyModal } from './ApiKeyModal';
import { ConfirmModal } from './ConfirmModal';
import { CustomRulesModal } from './CustomRulesModal';
import { OfficerEvalModal } from './OfficerEvalModal';
import { PiiWarningModal } from './PiiWarningModal';
import { PresetShareModal } from './PresetShareModal';
import { UploadPreviewModal } from './UploadPreviewModal';
import { WorkspaceModal } from './WorkspaceModal';

interface StudioModalsProps {
  config: GeminiRequestConfig;
  levelDef: LevelDef;
  uploadPreview: UploadPreviewState | null;
  onCopy: (text: string, trackId?: string) => void;
  onChangeUploadPreview: (next: UploadPreviewState | null) => void;
  onApplyUploadPreview: () => void;
}

export function StudioModals({
  config,
  levelDef,
  uploadPreview,
  onCopy,
  onChangeUploadPreview,
  onApplyUploadPreview,
}: StudioModalsProps) {
  const gradeLevel = useWorkspaceStore((s) => s.gradeLevel);
  const copiedIds = useWorkspaceStore((s) => s.copiedIds);
  const exportBackup = useWorkspaceStore((s) => s.exportBackup);
  const exportAllBackup = useWorkspaceStore((s) => s.exportAllBackup);
  const importBackup = useWorkspaceStore((s) => s.importBackup);
  const resetAll = useWorkspaceStore((s) => s.resetAll);

  const apiKey = useSettingsStore((s) => s.apiKey);
  const apiKeyMode = useSettingsStore((s) => s.apiKeyMode);
  const saveApiKey = useSettingsStore((s) => s.saveApiKey);

  const showApiKeyModal = useUiStore((s) => s.showApiKeyModal);
  const showWorkspaceModal = useUiStore((s) => s.showWorkspaceModal);
  const showOfficerModal = useUiStore((s) => s.showOfficerModal);
  const showCustomRulesModal = useUiStore((s) => s.showCustomRulesModal);
  const confirmModal = useUiStore((s) => s.confirmModal);
  const setShowApiKeyModal = useUiStore((s) => s.setShowApiKeyModal);
  const setShowWorkspaceModal = useUiStore((s) => s.setShowWorkspaceModal);
  const setShowOfficerModal = useUiStore((s) => s.setShowOfficerModal);
  const setShowCustomRulesModal = useUiStore((s) => s.setShowCustomRulesModal);
  const setShowPresetShareModal = useUiStore((s) => s.setShowPresetShareModal);
  const setToast = useUiStore((s) => s.setToast);
  const askConfirm = useUiStore((s) => s.askConfirm);
  const closeConfirm = useUiStore((s) => s.closeConfirm);

  return (
    <>
      {gradeLevel && (
        <>
          <UploadPreviewModal
            preview={uploadPreview}
            levelDef={levelDef}
            onChange={onChangeUploadPreview}
            onApply={onApplyUploadPreview}
          />
          <OfficerEvalModal
            open={showOfficerModal}
            onClose={() => setShowOfficerModal(false)}
            config={config}
            gradeLevel={gradeLevel}
            copiedIds={copiedIds}
            onCopy={onCopy}
            onNotify={setToast}
          />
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
        </>
      )}

      <CustomRulesModal
        open={showCustomRulesModal}
        onClose={() => setShowCustomRulesModal(false)}
      />
      <PresetShareModal />
      <PiiWarningModal />
      <ConfirmModal modal={confirmModal} onClose={closeConfirm} />

      <ApiKeyModal
        open={showApiKeyModal}
        onClose={() => setShowApiKeyModal(false)}
        apiKey={apiKey}
        storageMode={apiKeyMode}
        onSaveKey={(nextKey, nextMode) => {
          saveApiKey(nextKey, nextMode);
          setToast({
            type: 'success',
            message: nextKey
              ? nextMode === 'session'
                ? 'Gemini API 키가 공용 PC 보안 모드(세션 전용)로 저장되었습니다.'
                : 'Gemini API 키가 저장되었습니다.'
              : '저장된 API 키를 삭제했습니다.',
          });
        }}
      />
    </>
  );
}
