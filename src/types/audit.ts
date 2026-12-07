export type AuditFileFormat = 'xlsx' | 'pdf' | 'hwpx' | 'docx' | 'csv' | 'paste';

export type AuditDomainSection = 'subject' | 'creative' | 'behavior' | 'unknown';

export type AuditIssueCategory =
  | 'spacing'
  | 'format'
  | 'neis'
  | 'grammar'
  | 'content'
  | 'consistency';

export type AuditSeverity = 'error' | 'warn' | 'info';
export type AuditIssueSource = 'local' | 'ai';

export interface AuditIssue {
  id: string;
  recordId: string;
  source: AuditIssueSource;
  category: AuditIssueCategory;
  ruleCode: string;
  severity: AuditSeverity;
  title: string;
  message: string;
  start?: number;
  end?: number;
  snippet?: string;
  suggestion?: string;
  autoFixable?: boolean;
  status: 'open' | 'fixed' | 'ignored';
}

export interface SummarySheetRecord {
  id: string;
  studentNo: number;
  section: AuditDomainSection;
  areaLabel: string;
  byteLimit: number;
  originalText: string;
  currentText: string;
  aiAudited: boolean;
  isTransfer?: boolean;
}

export type SummaryDetectedLayout = 'wide-matrix' | 'long-table' | 'student-blocks' | 'manual';

export interface ParsedSummarySheet {
  fileName: string;
  format: AuditFileFormat;
  detectedLayout: SummaryDetectedLayout;
  records: SummarySheetRecord[];
  areas: string[];
  studentCount: number;
  strippedPiiSummary: string[];
  sanitizedRawTables: string[][][];
  parseWarnings: string[];
}

export interface ManualColumnMapping {
  tableIndex: number;
  headerRowIndex: number;
  layout: 'wide-matrix' | 'long-table';
  studentNoCol: number;
  areaCol?: number;
  contentCol?: number;
  selectedAreaCols?: number[];
}

export interface AuditFilterState {
  severity: 'all' | 'error' | 'warn';
  category: 'all' | AuditIssueCategory;
  area: string;
  search: string;
  onlyWithIssues: boolean;
  hideResolved: boolean;
}

export interface MechanicalFixSummary {
  fixedText: string;
  totalFixed: number;
  doubleSpaces: number;
  specialSpaces: number;
  edgeSpaces: number;
  punctSpaces: number;
  invisibleChars: number;
  doublePunct: number;
  linebreaks: number;
  missingEndPeriod: number;
  duplicateSentences: number;
}
