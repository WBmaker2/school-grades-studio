export type WarningSeverity = 'error' | 'warn';

export interface NeisWarningRule {
  category: string;
  level: WarningSeverity;
  regex: RegExp;
  tip: string;
}

export interface CustomNeisRule {
  id: string;
  keyword: string;
  level: WarningSeverity;
  tip: string;
}

export interface AuditConsistencyRule {
  id: string;
  preferredTerm: string;
  variantTerms: string[];
  tip: string;
}

export interface NeisWarning {
  category: string;
  level: WarningSeverity;
  matched: string[];
  tip: string;
}

export interface PiiFinding {
  category: string;
  severity: 'high' | 'medium';
  matches: string[];
}

export interface DuplicateInfo {
  score: number;
  peer: string;
  sameOpening: boolean;
}

export type AuditFixMode = 'shorten' | 'sanitize' | 'dedup' | 'coach' | 'proofread';

export interface CoachIssue {
  id: string;
  category: 'NEIS 기재 유의' | '상투어 과다' | '구체적 근거 부족' | '문장 호흡 점검' | '표현 다양성';
  severity: 'info' | 'suggest';
  message: string;
  matched?: string[];
}

export interface QualityCoachReport {
  score: number;
  grade: '우수' | '양호' | '보완 추천';
  issues: CoachIssue[];
  strengths: string[];
}

export interface GenerationProgress {
  active: boolean;
  label: string;
  current: number;
  total: number;
  streamPreview?: string;
}

export interface SessionStats {
  totalCalls: number;
  byModel: Record<string, number>;
  fallbackCount: number;
  dailyDate: string;
  dailyCalls: number;
  dailyLimit: number;
}

export interface ToastMessage {
  type: 'success' | 'error' | 'info';
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface ConfirmModalState {
  isOpen: boolean;
  message: string;
  onConfirm: (() => void) | null;
}

export interface ApiTestStatus {
  state: 'idle' | 'testing' | 'success' | 'error';
  message: string;
}

export interface RatingColumnPreview {
  label: string;
  headerContext?: string;
  studentCount: number;
  counts: Record<string, number>;
  positions: Record<string, string>;
}

export type StandardMatchSource = 'code' | 'plan' | 'curriculum' | 'none';

export type TopicEnrichSource = 'plan' | 'ai';

export interface MultiItemPreview {
  label: string;
  standard: string;
  standardSource?: StandardMatchSource;
  topic: string;
  rawTopic?: string;
  topicEnrichedFromPlan?: boolean;
  topicEnrichedSource?: TopicEnrichSource;
  counts: Record<string, number>;
  positions: Record<string, string>;
}

export interface UploadPreviewState {
  itemId: string;
  fileName: string;
  missingNumbers: number[];
  strippedPersonalInfo?: string[];
  multiItems: MultiItemPreview[] | null;
  standards: string[];
  usedPlanAssist?: boolean;
  planStandardCount?: number;
  levelMappingNotice?: string;
  topicText: string;
  rawTopicText?: string;
  topicEnrichedFromPlan?: boolean;
  topicEnrichedSource?: TopicEnrichSource;
  subject?: string;
  planContext?: string;
  aiEnrichStatus?: 'idle' | 'loading' | 'done' | 'error' | 'no-key';
  aiEnrichMessage?: string;
  ratingCols: RatingColumnPreview[];
  selectedCol: number;
}
