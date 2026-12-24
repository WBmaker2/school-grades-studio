import { DEFAULT_MODEL_ID, AVAILABLE_MODELS } from '../data/models';
import { DEFAULT_WRITING_STYLE } from '../data/stylePresets';
import type {
  BehaviorBatchRow,
  BehaviorData,
  CreativeData,
  CumulativeData,
  GradeLevel,
  LevelMode,
  SentenceHistoryEntry,
  SimilarSentenceData,
  SubjectData,
  WorkspaceSnapshot,
  WritingStyleConfig,
} from '../types/domain';
import {
  createDefaultLevelNames,
  DEFAULT_LEVEL_COUNTS,
  DEFAULT_LEVEL_POSITIONS,
  loadSavedLevelPreference,
  makeEvalItem,
} from '../utils/evalLevels';

export const DEFAULT_BEHAVIOR_DATA: BehaviorData = {
  personality: '매우우수',
  learning: '우수',
  social: '우수',
  selectedTags: {},
  customText: '',
  count: 5,
};

export const DEFAULT_CREATIVE_DATA: CreativeData = {
  category: '자율활동',
  count: 5,
  studentCount: 20,
  sentencesPerStudent: 3,
  creativeMode: 'option1',
  selectedEvents: [],
  customInput: '',
};

export const DEFAULT_SIMILAR_DATA: SimilarSentenceData = { inputSentence: '', count: 5 };
export const DEFAULT_CUMULATIVE_DATA: CumulativeData = { inputRecords: '', countPerSentence: 3 };

export function makeDefaultBatchRows(count = 10): BehaviorBatchRow[] {
  return Array.from({ length: count }, (_, i) => ({
    studentNo: i + 1,
    personality: '우수',
    learning: '우수',
    social: '우수',
    memo: '',
  }));
}

export function resizeBehaviorBatchRows(
  rows: BehaviorBatchRow[],
  targetSize: number,
): BehaviorBatchRow[] {
  const clamped = Math.max(1, Math.min(45, Math.round(targetSize)));
  if (clamped <= rows.length) {
    return rows.slice(0, clamped);
  }
  const next = [...rows];
  let nextNo = rows.length > 0 ? Math.max(...rows.map((r) => r.studentNo)) + 1 : 1;
  while (next.length < clamped) {
    next.push({
      studentNo: nextNo,
      personality: '우수',
      learning: '우수',
      social: '우수',
      memo: '',
    });
    nextNo += 1;
  }
  return next;
}

export function resolveModel(saved?: string): string {
  if (saved && AVAILABLE_MODELS.some((m) => m.id === saved)) return saved;
  return DEFAULT_MODEL_ID;
}

export interface WorkspaceFields {
  gradeLevel: GradeLevel | null;
  selectedModel: string;
  writingStyle: WritingStyleConfig;
  levelMode: LevelMode;
  levelNames: Record<string, string>;
  transferNumbers: string;
  subjectData: SubjectData;
  subjectResults: WorkspaceSnapshot['subjectResults'];
  tempSubjectResults: WorkspaceSnapshot['tempSubjectResults'];
  behaviorData: BehaviorData;
  behaviorResults: WorkspaceSnapshot['behaviorResults'];
  combinedBehaviorResult: string;
  behaviorBatchRows: BehaviorBatchRow[];
  behaviorBatchResults: NonNullable<WorkspaceSnapshot['behaviorBatchResults']>;
  creativeData: CreativeData;
  creativeResults: WorkspaceSnapshot['creativeResults'];
  tempCreativeResults: WorkspaceSnapshot['tempCreativeResults'];
  similarSentenceData: SimilarSentenceData;
  similarSentenceResults: WorkspaceSnapshot['similarSentenceResults'];
  cumulativeData: CumulativeData;
  cumulativeResults: WorkspaceSnapshot['cumulativeResults'];
  copiedIds: Record<string, boolean>;
  sentenceHistory: Record<string, SentenceHistoryEntry[]>;
}

export function snapshotToFields(
  data?: Partial<WorkspaceSnapshot>,
  keepGradeFrom?: GradeLevel | null,
): WorkspaceFields {
  const savedLevelPref = loadSavedLevelPreference();
  const hasExplicitMode =
    data?.levelMode === '3' || data?.levelMode === '4' || data?.levelMode === '5';
  const hasExplicitNames =
    Boolean(data?.levelNames) && Object.keys(data?.levelNames || {}).length > 0;
  const fallbackMode: LevelMode = savedLevelPref?.mode ?? '3';
  const baseNames = {
    ...createDefaultLevelNames(),
    ...(savedLevelPref?.names || {}),
  };

  return {
    gradeLevel:
      keepGradeFrom !== undefined ? (data?.gradeLevel ?? keepGradeFrom) : (data?.gradeLevel ?? null),
    selectedModel: resolveModel(data?.selectedModel),
    writingStyle: data?.writingStyle || DEFAULT_WRITING_STYLE,
    levelMode: hasExplicitMode ? data!.levelMode! : fallbackMode,
    levelNames: hasExplicitNames ? { ...baseNames, ...(data?.levelNames || {}) } : baseNames,
    transferNumbers: typeof data?.transferNumbers === 'string' ? data.transferNumbers : '',
    subjectData: data?.subjectData?.items?.length
      ? {
          items: data.subjectData.items.map((it) => ({
            ...it,
            counts: { ...DEFAULT_LEVEL_COUNTS, ...(it.counts || {}) },
            specificPositions: { ...DEFAULT_LEVEL_POSITIONS, ...(it.specificPositions || {}) },
          })),
        }
      : { items: [makeEvalItem()] },
    subjectResults: Array.isArray(data?.subjectResults) ? data.subjectResults : [],
    tempSubjectResults: Array.isArray(data?.tempSubjectResults) ? data.tempSubjectResults : [],
    behaviorData: data?.behaviorData || DEFAULT_BEHAVIOR_DATA,
    behaviorResults: Array.isArray(data?.behaviorResults) ? data.behaviorResults : [],
    combinedBehaviorResult:
      typeof data?.combinedBehaviorResult === 'string' ? data.combinedBehaviorResult : '',
    behaviorBatchRows: data?.behaviorBatchRows?.length
      ? data.behaviorBatchRows
      : makeDefaultBatchRows(10),
    behaviorBatchResults: Array.isArray(data?.behaviorBatchResults) ? data.behaviorBatchResults : [],
    creativeData: data?.creativeData || DEFAULT_CREATIVE_DATA,
    creativeResults: Array.isArray(data?.creativeResults) ? data.creativeResults : [],
    tempCreativeResults: Array.isArray(data?.tempCreativeResults) ? data.tempCreativeResults : [],
    similarSentenceData: data?.similarSentenceData || DEFAULT_SIMILAR_DATA,
    similarSentenceResults: Array.isArray(data?.similarSentenceResults)
      ? data.similarSentenceResults
      : [],
    cumulativeData: data?.cumulativeData || DEFAULT_CUMULATIVE_DATA,
    cumulativeResults: Array.isArray(data?.cumulativeResults) ? data.cumulativeResults : [],
    copiedIds: data?.copiedIds || {},
    sentenceHistory: data?.sentenceHistory || {},
  };
}

export function fieldsToSnapshot(f: WorkspaceFields): WorkspaceSnapshot {
  return {
    version: 4,
    savedAt: new Date().toISOString(),
    gradeLevel: f.gradeLevel,
    selectedModel: f.selectedModel,
    writingStyle: f.writingStyle,
    levelMode: f.levelMode,
    levelNames: f.levelNames,
    transferNumbers: f.transferNumbers,
    subjectData: f.subjectData,
    subjectResults: f.subjectResults.map(({ isLoading: _l, ...rest }) => rest),
    tempSubjectResults: f.tempSubjectResults,
    behaviorData: f.behaviorData,
    behaviorResults: f.behaviorResults.map(({ isLoading: _l, ...rest }) => rest),
    combinedBehaviorResult: f.combinedBehaviorResult,
    behaviorBatchRows: f.behaviorBatchRows,
    behaviorBatchResults: f.behaviorBatchResults.map(({ isLoading: _l, ...rest }) => rest),
    creativeData: f.creativeData,
    creativeResults: f.creativeResults.map(({ isLoading: _l, ...rest }) => rest),
    tempCreativeResults: f.tempCreativeResults,
    similarSentenceData: f.similarSentenceData,
    similarSentenceResults: f.similarSentenceResults,
    cumulativeData: f.cumulativeData,
    cumulativeResults: f.cumulativeResults,
    copiedIds: f.copiedIds,
    sentenceHistory: f.sentenceHistory,
  };
}
