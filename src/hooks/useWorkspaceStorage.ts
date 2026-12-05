import { useCallback, useEffect, useMemo, useState } from 'react';
import { AVAILABLE_MODELS, DEFAULT_MODEL_ID } from '../data/models';
import type {
  BehaviorData,
  BehaviorResultItem,
  CreativeData,
  CreativeResultItem,
  CumulativeData,
  GradeLevel,
  LevelMode,
  SimilarSentenceData,
  SimpleResultItem,
  SubjectData,
  SubjectResultItem,
  WorkspaceSnapshot,
} from '../types/domain';
import { createDefaultLevelNames, makeEvalItem } from '../utils/evalLevels';
import {
  clearWorkspaceSnapshot,
  exportWorkspaceJson,
  loadWorkspaceSnapshot,
  parseWorkspaceJson,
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

const DEFAULT_SIMILAR_DATA: SimilarSentenceData = {
  inputSentence: '',
  count: 5,
};

const DEFAULT_CUMULATIVE_DATA: CumulativeData = {
  inputRecords: '',
  countPerSentence: 3,
};

export function useWorkspaceStorage() {
  const initial = useMemo(() => loadWorkspaceSnapshot(), []);

  const [gradeLevel, setGradeLevel] = useState<GradeLevel | null>(() => initial?.gradeLevel ?? null);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const savedModel = initial?.selectedModel;
    if (savedModel && AVAILABLE_MODELS.some((m) => m.id === savedModel)) {
      return savedModel;
    }
    return DEFAULT_MODEL_ID;
  });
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
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => (initial ? '복원됨' : ''));

  const buildSnapshot = useCallback((): WorkspaceSnapshot => {
    return {
      version: 2,
      savedAt: new Date().toISOString(),
      gradeLevel,
      selectedModel,
      levelMode,
      levelNames,
      transferNumbers,
      subjectData,
      subjectResults: subjectResults.map(({ isLoading: _l, ...rest }) => rest),
      tempSubjectResults,
      behaviorData,
      behaviorResults: behaviorResults.map(({ isLoading: _l, ...rest }) => rest),
      combinedBehaviorResult,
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
    levelMode,
    levelNames,
    transferNumbers,
    subjectData,
    subjectResults,
    tempSubjectResults,
    behaviorData,
    behaviorResults,
    combinedBehaviorResult,
    creativeData,
    creativeResults,
    tempCreativeResults,
    similarSentenceData,
    similarSentenceResults,
    cumulativeData,
    cumulativeResults,
    copiedIds,
  ]);

  // 500ms 디바운스 자동 저장
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (saveWorkspaceSnapshot(buildSnapshot())) {
        const now = new Date();
        setLastSavedAt(
          `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        );
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [buildSnapshot]);

  const exportBackup = useCallback(() => {
    exportWorkspaceJson(buildSnapshot());
  }, [buildSnapshot]);

  const importBackup = useCallback(async (file: File) => {
    const data = await parseWorkspaceJson(file);
    if (data.gradeLevel) setGradeLevel(data.gradeLevel);
    if (data.selectedModel) setSelectedModel(data.selectedModel);
    if (data.levelMode) setLevelMode(data.levelMode);
    if (data.levelNames) setLevelNames(data.levelNames);
    if (typeof data.transferNumbers === 'string') setTransferNumbers(data.transferNumbers);
    if (data.subjectData?.items?.length) setSubjectData(data.subjectData);
    if (Array.isArray(data.subjectResults)) setSubjectResults(data.subjectResults);
    if (Array.isArray(data.tempSubjectResults)) setTempSubjectResults(data.tempSubjectResults);
    if (data.behaviorData) setBehaviorData(data.behaviorData);
    if (Array.isArray(data.behaviorResults)) setBehaviorResults(data.behaviorResults);
    if (typeof data.combinedBehaviorResult === 'string') {
      setCombinedBehaviorResult(data.combinedBehaviorResult);
    }
    if (data.creativeData) setCreativeData(data.creativeData);
    if (Array.isArray(data.creativeResults)) setCreativeResults(data.creativeResults);
    if (Array.isArray(data.tempCreativeResults)) setTempCreativeResults(data.tempCreativeResults);
    if (data.similarSentenceData) setSimilarSentenceData(data.similarSentenceData);
    if (Array.isArray(data.similarSentenceResults)) {
      setSimilarSentenceResults(data.similarSentenceResults);
    }
    if (data.cumulativeData) setCumulativeData(data.cumulativeData);
    if (Array.isArray(data.cumulativeResults)) setCumulativeResults(data.cumulativeResults);
    if (data.copiedIds) setCopiedIds(data.copiedIds);
  }, []);

  const resetAll = useCallback(() => {
    clearWorkspaceSnapshot();
    setSubjectData({ items: [makeEvalItem()] });
    setSubjectResults([]);
    setTempSubjectResults([]);
    setBehaviorData(DEFAULT_BEHAVIOR_DATA);
    setBehaviorResults([]);
    setCombinedBehaviorResult('');
    setCreativeData(DEFAULT_CREATIVE_DATA);
    setCreativeResults([]);
    setTempCreativeResults([]);
    setSimilarSentenceData(DEFAULT_SIMILAR_DATA);
    setSimilarSentenceResults([]);
    setCumulativeData(DEFAULT_CUMULATIVE_DATA);
    setCumulativeResults([]);
    setTransferNumbers('');
    setCopiedIds({});
  }, []);

  return {
    gradeLevel,
    setGradeLevel,
    selectedModel,
    setSelectedModel,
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
