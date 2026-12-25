import { create } from 'zustand';
import type { RateLimitWaitReason } from '../services/rateLimiter';
import type { SubStepState, WorkspaceId } from '../types/domain';
import type {
  ConfirmModalState,
  GenerationProgress,
  PiiFinding,
  ToastMessage,
} from '../types/neis';
import { detectPromptPii, hasHighSeverityPii } from '../utils/piiGuard';

export type PiiDecision = 'mask' | 'proceed' | 'cancel';

export interface PiiModalRequest {
  findings: PiiFinding[];
  hasHighSeverity: boolean;
  resolve: (decision: PiiDecision) => void;
}

interface UiStoreState {
  workspace: WorkspaceId;
  subStep: SubStepState;
  showLanding: boolean;
  headerFolded: boolean;
  showApiKeyModal: boolean;
  showWorkspaceModal: boolean;
  showOfficerModal: boolean;
  showCustomRulesModal: boolean;
  showPresetShareModal: boolean;
  showCommandPalette: boolean;
  showChangelogModal: boolean;
  externalSyncPending: boolean;
  incomingPresetCode: string | null;
  toast: ToastMessage | null;
  progress: GenerationProgress;
  rateLimitNotice: { secondsLeft: number; reason: RateLimitWaitReason } | null;
  confirmModal: ConfirmModalState;
  piiModal: PiiModalRequest | null;
  abortController: AbortController | null;

  setWorkspace: (w: WorkspaceId) => void;
  setSubStep: (updater: SubStepState | ((prev: SubStepState) => SubStepState)) => void;
  setShowLanding: (show: boolean) => void;
  setHeaderFolded: (folded: boolean) => void;
  setShowApiKeyModal: (open: boolean) => void;
  setShowWorkspaceModal: (open: boolean) => void;
  setShowOfficerModal: (open: boolean) => void;
  setShowCustomRulesModal: (open: boolean) => void;
  setShowPresetShareModal: (open: boolean, incomingCode?: string | null) => void;
  setShowCommandPalette: (open: boolean) => void;
  setShowChangelogModal: (open: boolean) => void;
  setExternalSyncPending: (pending: boolean) => void;
  setToast: (msg: ToastMessage | null) => void;
  setProgress: (p: GenerationProgress) => void;
  setRateLimitNotice: (
    notice: { secondsLeft: number; reason: RateLimitWaitReason } | null,
  ) => void;
  askConfirm: (message: string, onConfirm: () => void) => void;
  closeConfirm: () => void;

  startAbortable: () => AbortSignal;
  clearAbort: () => void;
  abortActive: () => void;

  requestPiiDecision: (rawText: string) => Promise<PiiDecision>;
  resolvePiiModal: (decision: PiiDecision) => void;
}

export const useUiStore = create<UiStoreState>((set, get) => ({
  workspace: 'subject',
  subStep: {
    subject: 'setup',
    behavior: 'setup',
    creative: 'setup',
    tools: 'similar',
  },
  showLanding: false,
  headerFolded: false,
  showApiKeyModal: false,
  showWorkspaceModal: false,
  showOfficerModal: false,
  showCustomRulesModal: false,
  showPresetShareModal: false,
  showCommandPalette: false,
  showChangelogModal: false,
  externalSyncPending: false,
  incomingPresetCode: null,
  toast: null,
  progress: { active: false, label: '', current: 0, total: 0 },
  rateLimitNotice: null,
  confirmModal: { isOpen: false, message: '', onConfirm: null },
  piiModal: null,
  abortController: null,

  setWorkspace: (workspace) => set({ workspace, showLanding: false }),
  setSubStep: (updater) =>
    set((s) => ({
      subStep: typeof updater === 'function' ? updater(s.subStep) : updater,
    })),
  setShowLanding: (showLanding) => set({ showLanding }),
  setHeaderFolded: (headerFolded) => set({ headerFolded }),
  setShowApiKeyModal: (showApiKeyModal) => set({ showApiKeyModal }),
  setShowWorkspaceModal: (showWorkspaceModal) => set({ showWorkspaceModal }),
  setShowOfficerModal: (showOfficerModal) => set({ showOfficerModal }),
  setShowCustomRulesModal: (showCustomRulesModal) => set({ showCustomRulesModal }),
  setShowPresetShareModal: (showPresetShareModal, incomingCode) =>
    set({
      showPresetShareModal,
      incomingPresetCode: incomingCode !== undefined ? incomingCode : null,
    }),
  setShowCommandPalette: (showCommandPalette) => set({ showCommandPalette }),
  setShowChangelogModal: (showChangelogModal) => set({ showChangelogModal }),
  setExternalSyncPending: (externalSyncPending) => set({ externalSyncPending }),
  setToast: (toast) => {
    if (
      toast &&
      toast.type === 'error' &&
      !toast.action &&
      toast.message.includes('API 키가 설정되지 않았습니다')
    ) {
      set({
        toast: {
          ...toast,
          action: {
            label: 'API 키 설정',
            onClick: () => get().setShowApiKeyModal(true),
          },
        },
      });
      return;
    }
    set({ toast });
  },
  setProgress: (progress) =>
    set((s) => ({
      progress,
      rateLimitNotice: progress.active ? s.rateLimitNotice : null,
    })),
  setRateLimitNotice: (rateLimitNotice) => set({ rateLimitNotice }),
  askConfirm: (message, onConfirm) => set({ confirmModal: { isOpen: true, message, onConfirm } }),
  closeConfirm: () => set({ confirmModal: { isOpen: false, message: '', onConfirm: null } }),

  startAbortable: () => {
    get().abortController?.abort();
    const ctrl = new AbortController();
    set({ abortController: ctrl });
    return ctrl.signal;
  },
  clearAbort: () => set({ abortController: null }),
  abortActive: () => {
    get().abortController?.abort();
  },

  requestPiiDecision: (rawText) => {
    const findings = detectPromptPii(rawText);
    if (findings.length === 0) return Promise.resolve('proceed');
    return new Promise<PiiDecision>((resolve) => {
      set({
        piiModal: {
          findings,
          hasHighSeverity: hasHighSeverityPii(findings),
          resolve,
        },
      });
    });
  },

  resolvePiiModal: (decision) => {
    const pending = get().piiModal;
    set({ piiModal: null });
    pending?.resolve(decision);
  },
}));
