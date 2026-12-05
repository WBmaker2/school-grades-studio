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

export type AuditFixMode = 'shorten' | 'sanitize' | 'dedup';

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
}

export interface ToastMessage {
  type: 'success' | 'error' | 'info';
  message: string;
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
  studentCount: number;
  counts: Record<string, number>;
  positions: Record<string, string>;
}

export interface MultiItemPreview {
  label: string;
  standard: string;
  topic: string;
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
  topicText: string;
  ratingCols: RatingColumnPreview[];
  selectedCol: number;
}
