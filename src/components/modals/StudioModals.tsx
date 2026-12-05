import type { GeminiRequestConfig } from '../../services/geminiClient';
import type { GradeLevel, LevelDef } from '../../types/domain';
import type { ConfirmModalState, ToastMessage, UploadPreviewState } from '../../types/neis';
import { ApiKeyModal } from './ApiKeyModal';
import { ConfirmModal } from './ConfirmModal';
import { OfficerEvalModal } from './OfficerEvalModal';
import { UploadPreviewModal } from './UploadPreviewModal';
import { WorkspaceModal } from './WorkspaceModal';

interface StudioModalsProps {
  gradeLevel: GradeLevel | null;
  apiKey: string;
  selectedModel: string;
  config: GeminiRequestConfig;
  levelDef: LevelDef;
  copiedIds: Record<string, boolean>;
  showApiKeyModal: boolean;
  showWorkspaceModal: boolean;
  showOfficerModal: boolean;
  uploadPreview: UploadPreviewState | null;
  confirmModal: ConfirmModalState;
  onCloseApiKey: () => void;
  onSelectModel: (model: string) => void;
  onSaveApiKey: (key: string) => void;
  onCloseWorkspace: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAll: () => void;
  onCloseOfficer: () => void;
  onCopy: (text: string, trackId?: string) => void;
  onNotify: (msg: ToastMessage) => void;
  onChangeUploadPreview: (next: UploadPreviewState | null) => void;
  onApplyUploadPreview: () => void;
  onCloseConfirm: () => void;
}

export function StudioModals(props: StudioModalsProps) {
  return (
    <>
      {props.gradeLevel && (
        <>
          <UploadPreviewModal
            preview={props.uploadPreview}
            levelDef={props.levelDef}
            onChange={props.onChangeUploadPreview}
            onApply={props.onApplyUploadPreview}
          />
          <OfficerEvalModal
            open={props.showOfficerModal}
            onClose={props.onCloseOfficer}
            config={props.config}
            gradeLevel={props.gradeLevel}
            copiedIds={props.copiedIds}
            onCopy={props.onCopy}
            onNotify={props.onNotify}
          />
          <WorkspaceModal
            open={props.showWorkspaceModal}
            onClose={props.onCloseWorkspace}
            onExportBackup={props.onExportBackup}
            onImportBackup={props.onImportBackup}
            onResetAll={props.onResetAll}
          />
          <ConfirmModal modal={props.confirmModal} onClose={props.onCloseConfirm} />
        </>
      )}

      <ApiKeyModal
        open={props.showApiKeyModal}
        onClose={props.onCloseApiKey}
        apiKey={props.apiKey}
        selectedModel={props.selectedModel}
        onSelectModel={props.onSelectModel}
        onSaveKey={props.onSaveApiKey}
      />
    </>
  );
}
