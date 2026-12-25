export type GradeLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type WorkspaceId = 'subject' | 'behavior' | 'creative' | 'tools' | 'audit';

export interface SubStepState {
  subject: 'setup' | 'result';
  behavior: 'setup' | 'result' | 'batch';
  creative: 'setup' | 'result';
  tools: 'similar' | 'cumulative';
}

export interface WritingStyleConfig {
  tone: 'balanced' | 'objective' | 'warm' | 'action';
  length: 'concise' | 'standard' | 'detailed';
  exampleText: string;
}

export interface BehaviorBatchRow {
  studentNo: number;
  personality: string;
  learning: string;
  social: string;
  memo: string;
}

export interface BehaviorBatchResultItem {
  id: string;
  studentNo: number;
  text: string;
  isLoading?: boolean;
  isEditing?: boolean;
}

export interface ProjectSlotMeta {
  id: string;
  name: string;
  updatedAt: string;
}

export interface ProjectSlotRecord extends ProjectSlotMeta {
  snapshot: Partial<WorkspaceSnapshot>;
}

export interface ProjectStoreV3 {
  version: 3;
  activeSlotId: string;
  slots: ProjectSlotRecord[];
}

export type LevelMode = '3' | '4' | '5';

export type LevelId5 = 'A' | 'B' | 'C' | 'D' | 'E';
export type LevelId4 = '매우잘함' | '잘함' | '보통' | '노력요함';
export type LevelId3 = '상' | '중' | '하';
export type LevelId = LevelId5 | LevelId4 | LevelId3;

export interface LevelDef {
  mode: LevelMode;
  ids: LevelId[];
  labels: Record<string, string>;
}

export interface EvalItem {
  id: string;
  subject: string;
  topic: string;
  achievementStandard: string;
  manualStandard: string;
  /** 수행평가 계획 파일에서 해당 과목만 발췌한 AI 참고자료 */
  performancePlanContext?: string;
  /** 참고자료로 불러온 수행평가 계획 원본 파일명 */
  performancePlanFileName?: string;
  /** 수행평가 계획 자동 발췌 요약 메타데이터 */
  performancePlanMeta?: {
    matchedLineCount: number;
    totalLineCount: number;
    detectedSubjectCount: number;
  };
  counts: Record<string, number>;
  specificPositions: Record<string, string>;
}

export interface SubjectData {
  items: EvalItem[];
}

export interface SubjectResultItem {
  id: string | number;
  level: string;
  levelId?: string;
  text: string;
  position?: number;
  studentNo?: number;
  itemIndex?: number;
  itemLabel?: string;
  isBlank?: boolean;
  isEditing?: boolean;
  isLoading?: boolean;
}

export type BehaviorTagState = 'positive' | 'negative';

export interface BehaviorData {
  personality: string;
  learning: string;
  social: string;
  selectedTags: Record<string, BehaviorTagState>;
  customText: string;
  count: number;
}

export interface BehaviorResultItem {
  id: string | number;
  text: string;
  isLoading?: boolean;
}

export interface BehaviorSummaryLevels {
  학습: string;
  인성: string;
  교우관계: string;
}

export type CreativeCategory = '자율활동' | '동아리활동' | '봉사활동' | '진로활동';
export type CreativeMode = 'option1' | 'option2';

export interface CreativeData {
  category: CreativeCategory;
  count: number;
  studentCount: number;
  sentencesPerStudent: number;
  creativeMode: CreativeMode;
  selectedEvents: string[];
  customInput: string;
}

export interface CreativeResultItem {
  id: string | number;
  level?: string;
  text: string;
  studentNo?: number;
  isBlank?: boolean;
  isLoading?: boolean;
  isEditing?: boolean;
}

export interface OfficerResultItem {
  id: number;
  position: '회장' | '부회장';
  text: string;
  isEditing: boolean;
  isRegenerating: boolean;
}

export interface SimilarSentenceData {
  inputSentence: string;
  count: number;
}

export interface CumulativeData {
  inputRecords: string;
  countPerSentence: number;
}

export interface SimpleResultItem {
  id: string;
  text: string;
}

export interface CurriculumStandard {
  code: string;
  domain?: string;
  text: string;
  isCustom?: boolean;
}

export interface CustomCurriculumEntry {
  id: string;
  gradeGroup: '12' | '34' | '56';
  subject: string;
  standard: CurriculumStandard;
}

export type GradeCurriculumMap = Record<string, CurriculumStandard[]>;

/**
 * tab: 창을 닫으면 키만 지움(기본), session: 공용 PC 보안 모드(검수 임시저장도 남기지 않음),
 * local: 이 브라우저에 키를 계속 저장
 */
export type ApiKeyStorageMode = 'tab' | 'session' | 'local';

export interface SentenceHistoryEntry {
  previous: string;
  savedAt: string;
  reason?: string;
}

export interface WorkspaceSnapshot {
  version: number;
  savedAt: string;
  gradeLevel: GradeLevel | null;
  selectedModel: string;
  writingStyle?: WritingStyleConfig;
  levelMode: LevelMode;
  levelNames: Record<string, string>;
  transferNumbers: string;
  subjectData: SubjectData;
  subjectResults: SubjectResultItem[];
  tempSubjectResults: SubjectResultItem[];
  behaviorData: BehaviorData;
  behaviorResults: BehaviorResultItem[];
  combinedBehaviorResult: string;
  behaviorBatchRows?: BehaviorBatchRow[];
  behaviorBatchResults?: BehaviorBatchResultItem[];
  creativeData: CreativeData;
  creativeResults: CreativeResultItem[];
  tempCreativeResults: CreativeResultItem[];
  similarSentenceData: SimilarSentenceData;
  similarSentenceResults: SimpleResultItem[];
  cumulativeData: CumulativeData;
  cumulativeResults: SimpleResultItem[];
  copiedIds: Record<string, boolean>;
  sentenceHistory?: Record<string, SentenceHistoryEntry[]>;
}
