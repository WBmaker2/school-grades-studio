import { create } from 'zustand';
import type {
  BehaviorBatchResultItem,
  BehaviorBatchRow,
  BehaviorData,
  BehaviorResultItem,
  CreativeData,
  CreativeResultItem,
  CumulativeData,
  GradeLevel,
  LevelMode,
  ProjectStoreV3,
  SimilarSentenceData,
  SimpleResultItem,
  SubjectData,
  SubjectResultItem,
  WorkspaceSnapshot,
  WritingStyleConfig,
} from '../types/domain';
import {
  createDefaultLevelNames,
  loadSavedLevelPreference,
  makeEvalItem,
  saveLevelPreference,
} from '../utils/evalLevels';
import type { TeacherPresetPackV1 } from '../utils/presetShare';
import {
  clearWorkspaceSnapshot,
  exportAllSlotsJson,
  exportWorkspaceJson,
  parseBackupFile,
} from '../utils/storage';
import {
  getStorageUsageSummary,
  loadInitialSyncStore,
  loadProjectStoreAsync,
  saveProjectStoreAsync,
  type StorageUsageSummary,
} from '../utils/storageDb';
import { broadcastTabSync } from '../utils/tabSync';
import { useUiStore } from './useUiStore';
import {
  fieldsToSnapshot,
  snapshotToFields,
  type WorkspaceFields,
} from './workspaceDefaults';

type Updater<T> = T | ((prev: T) => T);
const resolve = <T,>(val: Updater<T>, prev: T): T =>
  typeof val === 'function' ? (val as (p: T) => T)(prev) : val;

const MAX_HISTORY_DEPTH = 5;
let persistTimer: number | null = null;

interface WorkspaceStoreState extends WorkspaceFields {
  store: ProjectStoreV3;
  backend: 'indexeddb' | 'localstorage';
  isHydrated: boolean;
  lastSavedAt: string;
  storageError: string | null;
  storageUsage: StorageUsageSummary | null;

  hydrateFromDb: () => Promise<void>;
  refreshStorageUsage: () => Promise<void>;
  clearStorageError: () => void;

  setGradeLevel: (v: Updater<GradeLevel | null>) => void;
  setSelectedModel: (v: Updater<string>) => void;
  setWritingStyle: (v: Updater<WritingStyleConfig>) => void;
  setLevelMode: (v: Updater<LevelMode>) => void;
  setLevelNames: (v: Updater<Record<string, string>>) => void;
  setTransferNumbers: (v: Updater<string>) => void;
  setSubjectData: (v: Updater<SubjectData>) => void;
  setSubjectResults: (v: Updater<SubjectResultItem[]>) => void;
  setTempSubjectResults: (v: Updater<SubjectResultItem[]>) => void;
  setBehaviorData: (v: Updater<BehaviorData>) => void;
  setBehaviorResults: (v: Updater<BehaviorResultItem[]>) => void;
  setCombinedBehaviorResult: (v: Updater<string>) => void;
  setBehaviorBatchRows: (v: Updater<BehaviorBatchRow[]>) => void;
  setBehaviorBatchResults: (v: Updater<BehaviorBatchResultItem[]>) => void;
  setCreativeData: (v: Updater<CreativeData>) => void;
  setCreativeResults: (v: Updater<CreativeResultItem[]>) => void;
  setTempCreativeResults: (v: Updater<CreativeResultItem[]>) => void;
  setSimilarSentenceData: (v: Updater<SimilarSentenceData>) => void;
  setSimilarSentenceResults: (v: Updater<SimpleResultItem[]>) => void;
  setCumulativeData: (v: Updater<CumulativeData>) => void;
  setCumulativeResults: (v: Updater<SimpleResultItem[]>) => void;
  setCopiedIds: (v: Updater<Record<string, boolean>>) => void;

  pushSentenceHistory: (key: string, previousText: string, reason?: string) => void;
  popSentenceHistory: (key: string) => string | null;

  selectProjectSlot: (id: string) => void;
  syncActiveSlot: () => void;
  createProjectSlot: (name: string, presetSnapshot?: Partial<WorkspaceSnapshot>) => void;
  renameProjectSlot: (id: string, name: string) => void;
  duplicateProjectSlot: (id: string) => void;
  deleteProjectSlot: (id: string) => void;
  applyPresetPack: (pack: TeacherPresetPackV1, mode: 'new-slot' | 'merge') => void;

  exportBackup: () => void;
  exportAllBackup: () => void;
  importBackup: (file: File) => Promise<'single' | 'all-slots'>;
  resetAll: () => void;
}

const syncInitial = loadInitialSyncStore();
const syncActiveSlot =
  syncInitial.slots.find((s) => s.id === syncInitial.activeSlotId) || syncInitial.slots[0];
const syncInitialFields = snapshotToFields(syncActiveSlot.snapshot);

export function hasGeneratedSubjectComments(
  fields: Pick<WorkspaceFields, 'subjectResults' | 'tempSubjectResults'>,
): boolean {
  return (
    fields.subjectResults.some((item) => !item.isBlank && item.text.trim().length > 0) ||
    fields.tempSubjectResults.some((item) => !item.isBlank && item.text.trim().length > 0)
  );
}

function syncSubjectSubStepForFields(
  fields: Pick<WorkspaceFields, 'subjectResults' | 'tempSubjectResults'>,
) {
  const nextSubjectStep = hasGeneratedSubjectComments(fields) ? 'result' : 'setup';
  useUiStore
    .getState()
    .setSubStep((prev) =>
      prev.subject === nextSubjectStep ? prev : { ...prev, subject: nextSubjectStep },
    );
}

syncSubjectSubStepForFields(syncInitialFields);

function syncCurrentSlotInStore(state: WorkspaceStoreState): ProjectStoreV3 {
  const snap = fieldsToSnapshot(state);
  return {
    ...state.store,
    slots: state.store.slots.map((s) =>
      s.id === state.store.activeSlotId ? { ...s, updatedAt: snap.savedAt, snapshot: snap } : s,
    ),
  };
}

export const useWorkspaceStore = create<WorkspaceStoreState>((set, get) => {
  const schedulePersist = () => {
    if (typeof window === 'undefined') return;
    if (persistTimer !== null) window.clearTimeout(persistTimer);
    persistTimer = window.setTimeout(async () => {
      persistTimer = null;
      const state = get();
      const nextStore = syncCurrentSlotInStore(state);
      const res = await saveProjectStoreAsync(nextStore);
      if (res.ok) {
        broadcastTabSync({ type: 'store-updated', activeSlotId: nextStore.activeSlotId });
      }
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      set({
        store: nextStore,
        backend: res.backend,
        lastSavedAt: res.ok ? stamp : state.lastSavedAt,
        storageError: res.ok ? null : res.error || '저장에 실패했습니다.',
      });
    }, 500);
  };

  const mutate = <K extends keyof WorkspaceFields>(key: K, val: Updater<WorkspaceFields[K]>) => {
    set((s) => ({ [key]: resolve(val, s[key]) }) as Partial<WorkspaceStoreState>);
    schedulePersist();
  };

  return {
    ...syncInitialFields,
    store: syncInitial,
    backend: 'indexeddb',
    isHydrated: false,
    lastSavedAt: syncActiveSlot.snapshot?.savedAt ? '복원됨' : '',
    storageError: null,
    storageUsage: null,

    hydrateFromDb: async () => {
      const prevState = get();
      const { store, backend } = await loadProjectStoreAsync();
      const active = store.slots.find((s) => s.id === store.activeSlotId) || store.slots[0];
      const usage = await getStorageUsageSummary(store, backend);
      const nextFields = snapshotToFields(active.snapshot);
      set({
        ...nextFields,
        store,
        backend,
        isHydrated: true,
        lastSavedAt: active.snapshot?.savedAt ? '복원됨' : '',
        storageUsage: usage,
      });
      if (!prevState.isHydrated || prevState.store.activeSlotId !== store.activeSlotId) {
        syncSubjectSubStepForFields(nextFields);
      }
    },

    refreshStorageUsage: async () => {
      const state = get();
      const synced = syncCurrentSlotInStore(state);
      const usage = await getStorageUsageSummary(synced, state.backend);
      set({ storageUsage: usage });
    },

    clearStorageError: () => set({ storageError: null }),

    setGradeLevel: (v) => mutate('gradeLevel', v),
    setSelectedModel: (v) => mutate('selectedModel', v),
    setWritingStyle: (v) => mutate('writingStyle', v),
    setLevelMode: (v) => {
      const nextMode = resolve(v, get().levelMode);
      set({ levelMode: nextMode });
      saveLevelPreference(nextMode, get().levelNames);
      schedulePersist();
    },
    setLevelNames: (v) => {
      const nextNames = resolve(v, get().levelNames);
      set({ levelNames: nextNames });
      saveLevelPreference(get().levelMode, nextNames);
      schedulePersist();
    },
    setTransferNumbers: (v) => mutate('transferNumbers', v),
    setSubjectData: (v) => mutate('subjectData', v),
    setSubjectResults: (v) => mutate('subjectResults', v),
    setTempSubjectResults: (v) => mutate('tempSubjectResults', v),
    setBehaviorData: (v) => mutate('behaviorData', v),
    setBehaviorResults: (v) => mutate('behaviorResults', v),
    setCombinedBehaviorResult: (v) => mutate('combinedBehaviorResult', v),
    setBehaviorBatchRows: (v) => mutate('behaviorBatchRows', v),
    setBehaviorBatchResults: (v) => mutate('behaviorBatchResults', v),
    setCreativeData: (v) => mutate('creativeData', v),
    setCreativeResults: (v) => mutate('creativeResults', v),
    setTempCreativeResults: (v) => mutate('tempCreativeResults', v),
    setSimilarSentenceData: (v) => mutate('similarSentenceData', v),
    setSimilarSentenceResults: (v) => mutate('similarSentenceResults', v),
    setCumulativeData: (v) => mutate('cumulativeData', v),
    setCumulativeResults: (v) => mutate('cumulativeResults', v),
    setCopiedIds: (v) => mutate('copiedIds', v),

    pushSentenceHistory: (key, previousText, reason) => {
      if (!previousText.trim()) return;
      mutate('sentenceHistory', (prev) => {
        const list = prev[key] || [];
        if (list[list.length - 1]?.previous === previousText) return prev;
        const nextList = [
          ...list,
          { previous: previousText, savedAt: new Date().toISOString(), reason },
        ].slice(-MAX_HISTORY_DEPTH);
        return { ...prev, [key]: nextList };
      });
    },

    popSentenceHistory: (key) => {
      const list = get().sentenceHistory[key] || [];
      if (list.length === 0) return null;
      const last = list[list.length - 1];
      mutate('sentenceHistory', (prev) => {
        const cur = prev[key] || [];
        if (cur.length <= 1) {
          const { [key]: _removed, ...rest } = prev;
          return rest;
        }
        return { ...prev, [key]: cur.slice(0, -1) };
      });
      return last.previous;
    },

    selectProjectSlot: (id) => {
      const state = get();
      const synced = syncCurrentSlotInStore(state);
      const target = synced.slots.find((s) => s.id === id);
      if (!target) return;
      const nextFields = snapshotToFields(target.snapshot, state.gradeLevel);
      const nextStore: ProjectStoreV3 = { ...synced, activeSlotId: id };
      set({
        ...nextFields,
        store: nextStore,
      });
      syncSubjectSubStepForFields(nextFields);
      void saveProjectStoreAsync(nextStore);
    },

    syncActiveSlot: () => {
      if (typeof window !== 'undefined' && persistTimer !== null) {
        window.clearTimeout(persistTimer);
        persistTimer = null;
      }
      const state = get();
      const nextStore = syncCurrentSlotInStore(state);
      set({ store: nextStore });
      void saveProjectStoreAsync(nextStore);
    },

    createProjectSlot: (name, presetSnapshot) => {
      const state = get();
      const synced = syncCurrentSlotInStore(state);
      const savedPref = loadSavedLevelPreference();
      const defaultNames = {
        ...createDefaultLevelNames(),
        ...(savedPref?.names || state.levelNames),
      };
      const newId = `slot_${Date.now()}`;
      const newSnap: Partial<WorkspaceSnapshot> = presetSnapshot || {
        gradeLevel: state.gradeLevel,
        selectedModel: state.selectedModel,
        writingStyle: state.writingStyle,
        levelMode: savedPref?.mode ?? state.levelMode,
        levelNames: defaultNames,
      };
      const nextStore: ProjectStoreV3 = {
        version: 3,
        activeSlotId: newId,
        slots: [
          ...synced.slots,
          { id: newId, name, updatedAt: new Date().toISOString(), snapshot: newSnap },
        ],
      };
      const nextFields = snapshotToFields(newSnap, presetSnapshot ? undefined : state.gradeLevel);
      set({
        ...nextFields,
        store: nextStore,
      });
      syncSubjectSubStepForFields(nextFields);
      void saveProjectStoreAsync(nextStore);
    },

    renameProjectSlot: (id, name) => {
      const state = get();
      const nextStore: ProjectStoreV3 = {
        ...state.store,
        slots: state.store.slots.map((s) => (s.id === id ? { ...s, name } : s)),
      };
      set({ store: nextStore });
      void saveProjectStoreAsync(nextStore);
    },

    duplicateProjectSlot: (id) => {
      const state = get();
      const synced = syncCurrentSlotInStore(state);
      const target = synced.slots.find((s) => s.id === id);
      if (!target) return;
      const copyId = `slot_${Date.now()}`;
      const copySnap = JSON.parse(JSON.stringify(target.snapshot)) as Partial<WorkspaceSnapshot>;
      const nextStore: ProjectStoreV3 = {
        version: 3,
        activeSlotId: copyId,
        slots: [
          ...synced.slots,
          {
            id: copyId,
            name: `${target.name} 사본`,
            updatedAt: new Date().toISOString(),
            snapshot: copySnap,
          },
        ],
      };
      const nextFields = snapshotToFields(copySnap, state.gradeLevel);
      set({ ...nextFields, store: nextStore });
      syncSubjectSubStepForFields(nextFields);
      void saveProjectStoreAsync(nextStore);
    },

    deleteProjectSlot: (id) => {
      const state = get();
      if (state.store.slots.length <= 1) return;
      const remaining = state.store.slots.filter((s) => s.id !== id);
      const switching = state.store.activeSlotId === id;
      const nextActive = switching ? remaining[0].id : state.store.activeSlotId;
      const nextStore: ProjectStoreV3 = {
        ...state.store,
        activeSlotId: nextActive,
        slots: remaining,
      };
      if (switching) {
        const nextFields = snapshotToFields(remaining[0].snapshot, state.gradeLevel);
        set({ ...nextFields, store: nextStore });
        syncSubjectSubStepForFields(nextFields);
      } else {
        set({ store: nextStore });
      }
      void saveProjectStoreAsync(nextStore);
    },

    applyPresetPack: (pack, mode) => {
      const state = get();
      const mappedItems =
        pack.subjectTemplates && pack.subjectTemplates.length > 0
          ? pack.subjectTemplates.map((t) => ({
              ...makeEvalItem(),
              subject: t.subject,
              topic: t.topic,
              achievementStandard: t.achievementStandard,
              manualStandard: t.manualStandard,
            }))
          : undefined;

      if (mode === 'new-slot') {
        const snap: Partial<WorkspaceSnapshot> = {
          gradeLevel: pack.gradeLevel,
          selectedModel: state.selectedModel,
          writingStyle: pack.writingStyle || state.writingStyle,
          levelMode: pack.levelMode || state.levelMode,
          levelNames: pack.levelNames || state.levelNames,
          subjectData: mappedItems ? { items: mappedItems } : undefined,
          creativeData: pack.creativeEvents
            ? { ...state.creativeData, selectedEvents: pack.creativeEvents }
            : undefined,
        };
        get().createProjectSlot(pack.title, snap);
        return;
      }

      set((prev) => ({
        gradeLevel: pack.gradeLevel,
        writingStyle: pack.writingStyle || prev.writingStyle,
        levelMode: pack.levelMode || prev.levelMode,
        levelNames: pack.levelNames || prev.levelNames,
        subjectData: mappedItems ? { items: mappedItems } : prev.subjectData,
        creativeData: pack.creativeEvents
          ? { ...prev.creativeData, selectedEvents: pack.creativeEvents }
          : prev.creativeData,
      }));
      schedulePersist();
    },

    exportBackup: () => {
      const state = get();
      const activeName =
        state.store.slots.find((s) => s.id === state.store.activeSlotId)?.name || '생기부백업';
      exportWorkspaceJson(fieldsToSnapshot(state), activeName);
    },

    exportAllBackup: () => {
      const synced = syncCurrentSlotInStore(get());
      exportAllSlotsJson(synced);
    },

    importBackup: async (file) => {
      const parsed = await parseBackupFile(file);
      if (parsed.kind === 'all-slots') {
        const active =
          parsed.store.slots.find((s) => s.id === parsed.store.activeSlotId) || parsed.store.slots[0];
        const nextFields = snapshotToFields(active.snapshot);
        set({
          ...nextFields,
          store: parsed.store,
        });
        syncSubjectSubStepForFields(nextFields);
        await saveProjectStoreAsync(parsed.store);
        return 'all-slots';
      }
      const nextFields = snapshotToFields(parsed.snapshot);
      set({ ...nextFields });
      syncSubjectSubStepForFields(nextFields);
      schedulePersist();
      return 'single';
    },

    resetAll: () => {
      clearWorkspaceSnapshot();
      const state = get();
      const savedPref = loadSavedLevelPreference();
      const nextFields = snapshotToFields(
        {
          gradeLevel: state.gradeLevel,
          selectedModel: state.selectedModel,
          writingStyle: state.writingStyle,
          levelMode: savedPref?.mode ?? state.levelMode,
          levelNames: savedPref?.names
            ? { ...createDefaultLevelNames(), ...savedPref.names }
            : state.levelNames,
        },
        state.gradeLevel,
      );
      set({ ...nextFields });
      syncSubjectSubStepForFields(nextFields);
      schedulePersist();
    },
  };
});
