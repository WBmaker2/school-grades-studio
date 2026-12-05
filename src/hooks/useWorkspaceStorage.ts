import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AVAILABLE_MODELS, DEFAULT_MODEL_ID } from '../data/models';
import { DEFAULT_WRITING_STYLE } from '../data/stylePresets';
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
  ProjectSlotMeta,
  ProjectStoreV3,
  SimilarSentenceData,
  SimpleResultItem,
  SubjectData,
  SubjectResultItem,
  WorkspaceSnapshot,
  WritingStyleConfig,
} from '../types/domain';
import { createDefaultLevelNames, makeEvalItem } from '../utils/evalLevels';
import {
  clearWorkspaceSnapshot,
  exportWorkspaceJson,
  loadProjectStore,
  parseWorkspaceJson,
  saveProjectStore,
  saveWorkspaceSnapshot,
} from '../utils/storage';

const DEFAULT_BEHAVIOR_DATA: BehaviorData = {
  personality: '매우우수',
  learning: '우수',
  social: '우수',
  selectedTags: {},
  customText: '',
  count: 5,
};

const DEFAULT_CREATIVE_DATA: CreativeData = {
  category: '자율활동',
  count: 5,
  studentCount: 20,
  sentencesPerStudent: 3,
  creativeMode: 'option1',
  selectedEvents: [],
  customInput: '',
};

const DEFAULT_SIMILAR_DATA: SimilarSentenceData = { inputSentence: '', count: 5 };
const DEFAULT_CUMULATIVE_DATA: CumulativeData = { inputRecords: '', countPerSentence: 3 };

export function makeDefaultBatchRows(count = 10): BehaviorBatchRow[] {
  return Array.from({ length: count }, (_, i) => ({
    studentNo: i + 1,
    personality: '우수',
    learning: '우수',
    social: '우수',
    memo: '',
  }));
}

function resolveModel(saved?: string): string {
  if (saved && AVAILABLE_MODELS.some((m) => m.id === saved)) return saved;
  return DEFAULT_MODEL_ID;
}

export function useWorkspaceStorage() {
  const initialStore = useMemo(() => loadProjectStore(), []);
  const initialSlot =
    initialStore.slots.find((s) => s.id === initialStore.activeSlotId) || initialStore.slots[0];
  const initial = initialSlot.snapshot;

  const [store, setStore] = useState<ProjectStoreV3>(initialStore);
  const activeSlotIdRef = useRef(initialStore.activeSlotId);
  activeSlotIdRef.current = store.activeSlotId;

  const [gradeLevel, setGradeLevel] = useState<GradeLevel | null>(() => initial?.gradeLevel ?? null);
  const [selectedModel, setSelectedModel] = useState<string>(() => resolveModel(initial?.selectedModel));
  const [writingStyle, setWritingStyle] = useState<WritingStyleConfig>(
    () => initial?.writingStyle || DEFAULT_WRITING_STYLE,
  );
  const [levelMode, setLevelMode] = useState<LevelMode>(() => initial?.levelMode || '4');
  const [levelNames, setLevelNames] = useState<Record<string, string>>(
    () => initial?.levelNames || createDefaultLevelNames(),
  );
  const [transferNumbers, setTransferNumbers] = useState<string>(() => initial?.transferNumbers || '');

  const [subjectData, setSubjectData] = useState<SubjectData>(() =>
    initial?.subjectData?.items?.length ? initial.subjectData : { items: [makeEvalItem()] },
  );
  const [subjectResults, setSubjectResults] = useState<SubjectResultItem[]>(() => initial?.subjectResults || []);
  const [tempSubjectResults, setTempSubjectResults] = useState<SubjectResultItem[]>(
    () => initial?.tempSubjectResults || [],
  );

  const [behaviorData, setBehaviorData] = useState<BehaviorData>(
    () => initial?.behaviorData || DEFAULT_BEHAVIOR_DATA,
  );
  const [behaviorResults, setBehaviorResults] = useState<BehaviorResultItem[]>(
    () => initial?.behaviorResults || [],
  );
  const [combinedBehaviorResult, setCombinedBehaviorResult] = useState<string>(
    () => initial?.combinedBehaviorResult || '',
  );
  const [behaviorBatchRows, setBehaviorBatchRows] = useState<BehaviorBatchRow[]>(
    () => (initial?.behaviorBatchRows?.length ? initial.behaviorBatchRows : makeDefaultBatchRows(10)),
  );
  const [behaviorBatchResults, setBehaviorBatchResults] = useState<BehaviorBatchResultItem[]>(
    () => initial?.behaviorBatchResults || [],
  );

  const [creativeData, setCreativeData] = useState<CreativeData>(
    () => initial?.creativeData || DEFAULT_CREATIVE_DATA,
  );
  const [creativeResults, setCreativeResults] = useState<CreativeResultItem[]>(
    () => initial?.creativeResults || [],
  );
  const [tempCreativeResults, setTempCreativeResults] = useState<CreativeResultItem[]>(
    () => initial?.tempCreativeResults || [],
  );

  const [similarSentenceData, setSimilarSentenceData] = useState<SimilarSentenceData>(
    () => initial?.similarSentenceData || DEFAULT_SIMILAR_DATA,
  );
  const [similarSentenceResults, setSimilarSentenceResults] = useState<SimpleResultItem[]>(
    () => initial?.similarSentenceResults || [],
  );

  const [cumulativeData, setCumulativeData] = useState<CumulativeData>(
    () => initial?.cumulativeData || DEFAULT_CUMULATIVE_DATA,
  );
  const [cumulativeResults, setCumulativeResults] = useState<SimpleResultItem[]>(
    () => initial?.cumulativeResults || [],
  );

  const [copiedIds, setCopiedIds] = useState<Record<string, boolean>>(() => initial?.copiedIds || {});
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => (initial?.savedAt ? '복원됨' : ''));

  const applySnapshotToState = useCallback((data: Partial<WorkspaceSnapshot>, keepGrade = false) => {
    if (!keepGrade) setGradeLevel(data.gradeLevel ?? null);
    else if (data.gradeLevel) setGradeLevel(data.gradeLevel);
    setSelectedModel(resolveModel(data.selectedModel));
    setWritingStyle(data.writingStyle || DEFAULT_WRITING_STYLE);
    setLevelMode(data.levelMode || '4');
    setLevelNames(data.levelNames || createDefaultLevelNames());
    setTransferNumbers(typeof data.transferNumbers === 'string' ? data.transferNumbers : '');
    setSubjectData(data.subjectData?.items?.length ? data.subjectData : { items: [makeEvalItem()] });
    setSubjectResults(Array.isArray(data.subjectResults) ? data.subjectResults : []);
    setTempSubjectResults(Array.isArray(data.tempSubjectResults) ? data.tempSubjectResults : []);
    setBehaviorData(data.behaviorData || DEFAULT_BEHAVIOR_DATA);
    setBehaviorResults(Array.isArray(data.behaviorResults) ? data.behaviorResults : []);
    setCombinedBehaviorResult(
      typeof data.combinedBehaviorResult === 'string' ? data.combinedBehaviorResult : '',
    );
    setBehaviorBatchRows(
      data.behaviorBatchRows?.length ? data.behaviorBatchRows : makeDefaultBatchRows(10),
    );
    setBehaviorBatchResults(
      Array.isArray(data.behaviorBatchResults) ? data.behaviorBatchResults : [],
    );
    setCreativeData(data.creativeData || DEFAULT_CREATIVE_DATA);
    setCreativeResults(Array.isArray(data.creativeResults) ? data.creativeResults : []);
    setTempCreativeResults(Array.isArray(data.tempCreativeResults) ? data.tempCreativeResults : []);
    setSimilarSentenceData(data.similarSentenceData || DEFAULT_SIMILAR_DATA);
    setSimilarSentenceResults(
      Array.isArray(data.similarSentenceResults) ? data.similarSentenceResults : [],
    );
    setCumulativeData(data.cumulativeData || DEFAULT_CUMULATIVE_DATA);
    setCumulativeResults(Array.isArray(data.cumulativeResults) ? data.cumulativeResults : []);
    setCopiedIds(data.copiedIds || {});
  }, []);

  const buildSnapshot = useCallback((): WorkspaceSnapshot => {
    return {
      version: 3,
      savedAt: new Date().toISOString(),
      gradeLevel,
      selectedModel,
      writingStyle,
      levelMode,
      levelNames,
      transferNumbers,
      subjectData,
      subjectResults: subjectResults.map(({ isLoading: _l, ...rest }) => rest),
      tempSubjectResults,
      behaviorData,
      behaviorResults: behaviorResults.map(({ isLoading: _l, ...rest }) => rest),
      combinedBehaviorResult,
      behaviorBatchRows,
      behaviorBatchResults: behaviorBatchResults.map(({ isLoading: _l, ...rest }) => rest),
      creativeData,
      creativeResults: creativeResults.map(({ isLoading: _l, ...rest }) => rest),
      tempCreativeResults,
      similarSentenceData,
      similarSentenceResults,
      cumulativeData,
      cumulativeResults,
      copiedIds,
    };
  }, [
    gradeLevel,
    selectedModel,
    writingStyle,
    levelMode,
    levelNames,
    transferNumbers,
    subjectData,
    subjectResults,
    tempSubjectResults,
    behaviorData,
    behaviorResults,
    combinedBehaviorResult,
    behaviorBatchRows,
    behaviorBatchResults,
    creativeData,
    creativeResults,
    tempCreativeResults,
    similarSentenceData,
    similarSentenceResults,
    cumulativeData,
    cumulativeResults,
    copiedIds,
  ]);

  // 500ms 디바운스 자동 저장 (현재 활성 슬롯에 동기화)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const snap = buildSnapshot();
      saveWorkspaceSnapshot(snap);
      setStore((prev) => {
        const next: ProjectStoreV3 = {
          ...prev,
          slots: prev.slots.map((s) =>
            s.id === activeSlotIdRef.current
              ? { ...s, updatedAt: snap.savedAt, snapshot: snap }
              : s,
          ),
        };
        saveProjectStore(next);
        return next;
      });
      const now = new Date();
      setLastSavedAt(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, [buildSnapshot]);

  const projectSlots: ProjectSlotMeta[] = useMemo(
    () => store.slots.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
    [store.slots],
  );

  const selectProjectSlot = useCallback(
    (id: string) => {
      const currentSnap = buildSnapshot();
      setStore((prev) => {
        const syncedSlots = prev.slots.map((s) =>
          s.id === prev.activeSlotId ? { ...s, updatedAt: currentSnap.savedAt, snapshot: currentSnap } : s,
        );
        const target = syncedSlots.find((s) => s.id === id);
        if (!target) return prev;
        const next: ProjectStoreV3 = { ...prev, activeSlotId: id, slots: syncedSlots };
        saveProjectStore(next);
        applySnapshotToState(target.snapshot, true);
        return next;
      });
    },
    [buildSnapshot, applySnapshotToState],
  );

  const createProjectSlot = useCallback(
    (name: string, presetSnapshot?: Partial<WorkspaceSnapshot>) => {
      const currentSnap = buildSnapshot();
      const newId = `slot_${Date.now()}`;
      const newSnap: Partial<WorkspaceSnapshot> = presetSnapshot || {
        gradeLevel,
        selectedModel,
        writingStyle,
        levelMode,
        levelNames,
      };
      setStore((prev) => {
        const syncedSlots = prev.slots.map((s) =>
          s.id === prev.activeSlotId ? { ...s, updatedAt: currentSnap.savedAt, snapshot: currentSnap } : s,
        );
        const next: ProjectStoreV3 = {
          version: 3,
          activeSlotId: newId,
          slots: [
            ...syncedSlots,
            { id: newId, name, updatedAt: new Date().toISOString(), snapshot: newSnap },
          ],
        };
        saveProjectStore(next);
        return next;
      });
      applySnapshotToState(newSnap, !presetSnapshot);
    },
    [buildSnapshot, gradeLevel, selectedModel, writingStyle, levelMode, levelNames, applySnapshotToState],
  );

  const renameProjectSlot = useCallback((id: string, name: string) => {
    setStore((prev) => {
      const next: ProjectStoreV3 = {
        ...prev,
        slots: prev.slots.map((s) => (s.id === id ? { ...s, name } : s)),
      };
      saveProjectStore(next);
      return next;
    });
  }, []);

  const duplicateProjectSlot = useCallback(
    (id: string) => {
      const currentSnap = buildSnapshot();
      setStore((prev) => {
        const syncedSlots = prev.slots.map((s) =>
          s.id === prev.activeSlotId ? { ...s, updatedAt: currentSnap.savedAt, snapshot: currentSnap } : s,
        );
        const target = syncedSlots.find((s) => s.id === id);
        if (!target) return prev;
        const copyId = `slot_${Date.now()}`;
        const copySnap = JSON.parse(JSON.stringify(target.snapshot)) as Partial<WorkspaceSnapshot>;
        const next: ProjectStoreV3 = {
          version: 3,
          activeSlotId: copyId,
          slots: [
            ...syncedSlots,
            {
              id: copyId,
              name: `${target.name} 사본`,
              updatedAt: new Date().toISOString(),
              snapshot: copySnap,
            },
          ],
        };
        saveProjectStore(next);
        applySnapshotToState(copySnap, true);
        return next;
      });
    },
    [buildSnapshot, applySnapshotToState],
  );

  const deleteProjectSlot = useCallback(
    (id: string) => {
      setStore((prev) => {
        if (prev.slots.length <= 1) return prev;
        const remaining = prev.slots.filter((s) => s.id !== id);
        const nextActive = prev.activeSlotId === id ? remaining[0].id : prev.activeSlotId;
        const next: ProjectStoreV3 = { ...prev, activeSlotId: nextActive, slots: remaining };
        saveProjectStore(next);
        if (prev.activeSlotId === id) {
          applySnapshotToState(remaining[0].snapshot, true);
        }
        return next;
      });
    },
    [applySnapshotToState],
  );

  const exportBackup = useCallback(() => {
    const activeName = store.slots.find((s) => s.id === store.activeSlotId)?.name || '생기부백업';
    exportWorkspaceJson(buildSnapshot(), activeName);
  }, [buildSnapshot, store]);

  const importBackup = useCallback(
    async (file: File) => {
      const data = await parseWorkspaceJson(file);
      applySnapshotToState(data, false);
    },
    [applySnapshotToState],
  );

  const resetAll = useCallback(() => {
    clearWorkspaceSnapshot();
    applySnapshotToState({ gradeLevel, selectedModel, writingStyle }, true);
  }, [applySnapshotToState, gradeLevel, selectedModel, writingStyle]);

  return {
    projectSlots,
    activeSlotId: store.activeSlotId,
    selectProjectSlot,
    createProjectSlot,
    renameProjectSlot,
    duplicateProjectSlot,
    deleteProjectSlot,
    gradeLevel,
    setGradeLevel,
    selectedModel,
    setSelectedModel,
    writingStyle,
    setWritingStyle,
    levelMode,
    setLevelMode,
    levelNames,
    setLevelNames,
    transferNumbers,
    setTransferNumbers,
    subjectData,
    setSubjectData,
    subjectResults,
    setSubjectResults,
    tempSubjectResults,
    setTempSubjectResults,
    behaviorData,
    setBehaviorData,
    behaviorResults,
    setBehaviorResults,
    combinedBehaviorResult,
    setCombinedBehaviorResult,
    behaviorBatchRows,
    setBehaviorBatchRows,
    behaviorBatchResults,
    setBehaviorBatchResults,
    creativeData,
    setCreativeData,
    creativeResults,
    setCreativeResults,
    tempCreativeResults,
    setTempCreativeResults,
    similarSentenceData,
    setSimilarSentenceData,
    similarSentenceResults,
    setSimilarSentenceResults,
    cumulativeData,
    setCumulativeData,
    cumulativeResults,
    setCumulativeResults,
    copiedIds,
    setCopiedIds,
    lastSavedAt,
    exportBackup,
    importBackup,
    resetAll,
  };
}
