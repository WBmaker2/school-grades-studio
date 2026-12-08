import type { AuditFilterState, AuditIssue, ParsedSummarySheet, SummarySheetRecord } from '../types/audit';
import {
  type PersistedAuditSessionV1,
  stripRawTablesForStorage,
} from '../utils/auditSessionDb';
import { CROSS_RULE_CODES, type LocalAuditOptions } from '../utils/summaryLocalRules';

export interface AuditStoreState {
  sheet: ParsedSummarySheet | null;
  baselineSheet: ParsedSummarySheet | null;
  baselineTextByRecordId: Record<string, string>;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  ignoredSignatures: Record<string, boolean>;
  filters: AuditFilterState;
  showWhitespaceMarkers: boolean;
  undoStack: Record<string, string[]>;
  copiedRecordIds: Record<string, boolean>;

  isHydrated: boolean;
  persistenceEnabled: boolean;
  isPublicPcRestricted: boolean;
  lastSavedAt: string;

  hydrateAuditSession: (isPublicPcMode?: boolean) => Promise<void>;
  setPersistenceEnabled: (enabled: boolean) => void;
  enforcePublicPcMode: (isPublicPcMode: boolean) => void;

  loadParsedSheet: (parsed: ParsedSummarySheet, options: LocalAuditOptions) => void;
  loadBaselineSheet: (
    baseline: ParsedSummarySheet,
    options: LocalAuditOptions,
  ) => { matchedCount: number; copyPasteCount: number };
  clearBaselineSheet: (options: LocalAuditOptions) => void;
  rerunLocalAudit: (options: LocalAuditOptions) => void;
  mergeAiIssues: (auditedRecordIds: string[], aiIssues: AuditIssue[]) => void;

  updateRecordText: (recordId: string, nextText: string, options: LocalAuditOptions) => void;
  undoRecordText: (recordId: string, options: LocalAuditOptions) => boolean;
  restoreOriginalRecord: (recordId: string, options: LocalAuditOptions) => void;

  applySuggestion: (issueId: string, options: LocalAuditOptions) => boolean;
  ignoreIssue: (issueId: string) => void;
  reopenIssue: (issueId: string) => void;

  fixAllMechanicalIssues: (
    recordIds: string[] | null,
    options: LocalAuditOptions,
  ) => { fixedRecords: number; totalFixedItems: number };

  setFilters: (patch: Partial<AuditFilterState>) => void;
  resetFilters: () => void;
  toggleWhitespaceMarkers: () => void;
  markRecordCopied: (recordId: string) => void;
  clearSession: () => void;
}

export const DEFAULT_AUDIT_FILTERS: AuditFilterState = {
  severity: 'all',
  category: 'all',
  area: 'all',
  search: '',
  onlyWithIssues: false,
  hideResolved: true,
};

export function makeIgnoreSignature(issue: AuditIssue): string {
  return `${issue.recordId}::${issue.ruleCode}::${issue.snippet ?? ''}`;
}

export function applyIgnoredFlags(
  issues: AuditIssue[],
  ignoredSignatures: Record<string, boolean>,
): AuditIssue[] {
  return issues.map((iss) =>
    ignoredSignatures[makeIgnoreSignature(iss)] ? { ...iss, status: 'ignored' as const } : iss,
  );
}

export function isCrossLocalIssue(issue: AuditIssue): boolean {
  return issue.source === 'local' && CROSS_RULE_CODES.has(issue.ruleCode);
}

export function reconcileAiIssuesAfterEdit(
  aiIssues: AuditIssue[],
  recordsMap: Map<string, SummarySheetRecord>,
  editedRecordIds: Set<string>,
): AuditIssue[] {
  return aiIssues.map((issue) => {
    if (!editedRecordIds.has(issue.recordId) || issue.status !== 'open') return issue;
    const rec = recordsMap.get(issue.recordId);
    if (!rec) return issue;
    if (issue.snippet) {
      const idx = rec.currentText.indexOf(issue.snippet);
      if (idx === -1) {
        return { ...issue, status: 'fixed' as const };
      }
      return { ...issue, start: idx, end: idx + issue.snippet.length };
    }
    return issue;
  });
}

export function formatHm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function buildPersistedAuditPayload(params: {
  now: Date;
  sheet: ParsedSummarySheet;
  baselineSheet: ParsedSummarySheet | null;
  baselineTextByRecordId: Record<string, string>;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  ignoredSignatures: Record<string, boolean>;
  copiedRecordIds: Record<string, boolean>;
}): PersistedAuditSessionV1 {
  return {
    version: 1,
    savedAt: params.now.toISOString(),
    sheet: stripRawTablesForStorage(params.sheet),
    baselineSheet: params.baselineSheet ? stripRawTablesForStorage(params.baselineSheet) : null,
    baselineTextByRecordId: params.baselineTextByRecordId,
    records: params.records,
    issues: params.issues,
    ignoredSignatures: params.ignoredSignatures,
    copiedRecordIds: params.copiedRecordIds,
  };
}
