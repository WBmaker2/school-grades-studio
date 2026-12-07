import { create } from 'zustand';
import type {
  AuditFilterState,
  AuditIssue,
  ParsedSummarySheet,
  SummarySheetRecord,
} from '../types/audit';
import { compareSemesterSheets } from '../utils/semesterCompare';
import { applyIssueSuggestion, applyMechanicalAutoFixes } from '../utils/summaryAutoFix';
import { type LocalAuditOptions, runLocalSummaryAudit } from '../utils/summaryLocalRules';

const DEFAULT_FILTERS: AuditFilterState = {
  severity: 'all',
  category: 'all',
  area: 'all',
  search: '',
  onlyWithIssues: false,
  hideResolved: true,
};

function makeIgnoreSignature(issue: AuditIssue): string {
  return `${issue.recordId}::${issue.ruleCode}::${issue.snippet ?? ''}`;
}

function reconcileAiIssuesAfterEdit(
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

interface AuditStoreState {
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

export const useAuditStore = create<AuditStoreState>((set, get) => ({
  sheet: null,
  baselineSheet: null,
  baselineTextByRecordId: {},
  records: [],
  issues: [],
  ignoredSignatures: {},
  filters: DEFAULT_FILTERS,
  showWhitespaceMarkers: true,
  undoStack: {},
  copiedRecordIds: {},

  loadParsedSheet: (parsed, options) => {
    const localIssues = runLocalSummaryAudit(parsed.records, {
      ...options,
      oneShotNameLeaks: parsed.oneShotNameLeaks,
    });
    set({
      sheet: parsed,
      baselineSheet: null,
      baselineTextByRecordId: {},
      records: parsed.records,
      issues: localIssues,
      ignoredSignatures: {},
      filters: DEFAULT_FILTERS,
      undoStack: {},
      copiedRecordIds: {},
    });
  },

  loadBaselineSheet: (baseline, options) => {
    const state = get();
    const cmp = compareSemesterSheets(baseline.records, state.records);
    const aiIssues = state.issues.filter((i) => i.source === 'ai');
    const freshLocal = runLocalSummaryAudit(state.records, {
      ...options,
      oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
      baselineRecords: baseline.records,
    }).map((iss) =>
      state.ignoredSignatures[makeIgnoreSignature(iss)]
        ? { ...iss, status: 'ignored' as const }
        : iss,
    );
    set({
      baselineSheet: baseline,
      baselineTextByRecordId: cmp.baselineTextByRecordId,
      issues: [...freshLocal, ...aiIssues],
    });
    return { matchedCount: cmp.matchedCount, copyPasteCount: cmp.copyPasteCount };
  },

  clearBaselineSheet: (options) => {
    const state = get();
    const aiIssues = state.issues.filter((i) => i.source === 'ai');
    const freshLocal = runLocalSummaryAudit(state.records, {
      ...options,
      oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
    }).map((iss) =>
      state.ignoredSignatures[makeIgnoreSignature(iss)]
        ? { ...iss, status: 'ignored' as const }
        : iss,
    );
    set({
      baselineSheet: null,
      baselineTextByRecordId: {},
      issues: [...freshLocal, ...aiIssues],
    });
  },

  rerunLocalAudit: (options) => {
    const { sheet, baselineSheet, records, issues, ignoredSignatures } = get();
    if (records.length === 0) return;
    const aiIssues = issues.filter((i) => i.source === 'ai');
    const freshLocal = runLocalSummaryAudit(records, {
      ...options,
      oneShotNameLeaks: sheet?.oneShotNameLeaks,
      baselineRecords: baselineSheet?.records,
    }).map((iss) =>
      ignoredSignatures[makeIgnoreSignature(iss)] ? { ...iss, status: 'ignored' as const } : iss,
    );
    set({ issues: [...freshLocal, ...aiIssues] });
  },

  mergeAiIssues: (auditedRecordIds, aiIssues) => {
    const auditedSet = new Set(auditedRecordIds);
    set((state) => {
      const nextRecords = state.records.map((r) =>
        auditedSet.has(r.id) ? { ...r, aiAudited: true } : r,
      );
      const preservedIssues = state.issues.filter(
        (i) => !(i.source === 'ai' && auditedSet.has(i.recordId)),
      );
      const taggedAi = aiIssues.map((iss) =>
        state.ignoredSignatures[makeIgnoreSignature(iss)]
          ? { ...iss, status: 'ignored' as const }
          : iss,
      );
      return {
        records: nextRecords,
        issues: [...preservedIssues, ...taggedAi],
      };
    });
  },

  updateRecordText: (recordId, nextText, options) => {
    const state = get();
    const target = state.records.find((r) => r.id === recordId);
    if (!target || target.currentText === nextText) return;

    const prevStack = state.undoStack[recordId] ?? [];
    const nextUndoStack = {
      ...state.undoStack,
      [recordId]: [...prevStack.slice(-9), target.currentText],
    };

    const nextRecords = state.records.map((r) =>
      r.id === recordId ? { ...r, currentText: nextText } : r,
    );
    const recordsMap = new Map(nextRecords.map((r) => [r.id, r]));
    const freshLocal = runLocalSummaryAudit(nextRecords, {
      ...options,
      oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
      baselineRecords: state.baselineSheet?.records,
    }).map((iss) =>
      state.ignoredSignatures[makeIgnoreSignature(iss)]
        ? { ...iss, status: 'ignored' as const }
        : iss,
    );
    const reconciledAi = reconcileAiIssuesAfterEdit(
      state.issues.filter((i) => i.source === 'ai'),
      recordsMap,
      new Set([recordId]),
    );

    set({
      records: nextRecords,
      issues: [...freshLocal, ...reconciledAi],
      undoStack: nextUndoStack,
    });
  },

  undoRecordText: (recordId, options) => {
    const state = get();
    const stack = state.undoStack[recordId];
    if (!stack || stack.length === 0) return false;
    const previousText = stack[stack.length - 1];
    const nextUndoStack = {
      ...state.undoStack,
      [recordId]: stack.slice(0, -1),
    };
    const nextRecords = state.records.map((r) =>
      r.id === recordId ? { ...r, currentText: previousText } : r,
    );
    const recordsMap = new Map(nextRecords.map((r) => [r.id, r]));
    const freshLocal = runLocalSummaryAudit(nextRecords, {
      ...options,
      oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
      baselineRecords: state.baselineSheet?.records,
    }).map((iss) =>
      state.ignoredSignatures[makeIgnoreSignature(iss)]
        ? { ...iss, status: 'ignored' as const }
        : iss,
    );
    const reconciledAi = reconcileAiIssuesAfterEdit(
      state.issues.filter((i) => i.source === 'ai'),
      recordsMap,
      new Set([recordId]),
    );

    set({
      records: nextRecords,
      issues: [...freshLocal, ...reconciledAi],
      undoStack: nextUndoStack,
    });
    return true;
  },

  restoreOriginalRecord: (recordId, options) => {
    const target = get().records.find((r) => r.id === recordId);
    if (!target || target.currentText === target.originalText) return;
    get().updateRecordText(recordId, target.originalText, options);
  },

  applySuggestion: (issueId, options) => {
    const state = get();
    const issue = state.issues.find((i) => i.id === issueId);
    if (!issue || issue.suggestion === undefined) return false;
    const record = state.records.find((r) => r.id === issue.recordId);
    if (!record) return false;

    const fixedText = applyIssueSuggestion(record.currentText, issue);
    if (fixedText === record.currentText) return false;

    state.updateRecordText(record.id, fixedText, options);
    // AI 이슈였다면 명시적으로 fixed 마킹
    if (issue.source === 'ai') {
      set((s) => ({
        issues: s.issues.map((i) => (i.id === issueId ? { ...i, status: 'fixed' } : i)),
      }));
    }
    return true;
  },

  ignoreIssue: (issueId) => {
    set((state) => {
      const target = state.issues.find((i) => i.id === issueId);
      if (!target) return state;
      const sig = makeIgnoreSignature(target);
      return {
        ignoredSignatures: { ...state.ignoredSignatures, [sig]: true },
        issues: state.issues.map((i) => (i.id === issueId ? { ...i, status: 'ignored' } : i)),
      };
    });
  },

  reopenIssue: (issueId) => {
    set((state) => {
      const target = state.issues.find((i) => i.id === issueId);
      if (!target) return state;
      const sig = makeIgnoreSignature(target);
      const nextIgnored = { ...state.ignoredSignatures };
      delete nextIgnored[sig];
      return {
        ignoredSignatures: nextIgnored,
        issues: state.issues.map((i) => (i.id === issueId ? { ...i, status: 'open' } : i)),
      };
    });
  },

  fixAllMechanicalIssues: (recordIds, options) => {
    const state = get();
    const targetSet = recordIds ? new Set(recordIds) : null;
    let fixedRecords = 0;
    let totalFixedItems = 0;
    const nextUndoStack = { ...state.undoStack };
    const editedIds = new Set<string>();

    const nextRecords = state.records.map((rec) => {
      if (targetSet && !targetSet.has(rec.id)) return rec;
      if (!rec.currentText.trim()) return rec;
      const res = applyMechanicalAutoFixes(rec.currentText);
      if (res.totalFixed > 0 && res.fixedText !== rec.currentText) {
        fixedRecords++;
        totalFixedItems += res.totalFixed;
        editedIds.add(rec.id);
        const prev = nextUndoStack[rec.id] ?? [];
        nextUndoStack[rec.id] = [...prev.slice(-9), rec.currentText];
        return { ...rec, currentText: res.fixedText };
      }
      return rec;
    });

    if (fixedRecords === 0) return { fixedRecords: 0, totalFixedItems: 0 };

    const recordsMap = new Map(nextRecords.map((r) => [r.id, r]));
    const freshLocal = runLocalSummaryAudit(nextRecords, {
      ...options,
      oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
      baselineRecords: state.baselineSheet?.records,
    }).map((iss) =>
      state.ignoredSignatures[makeIgnoreSignature(iss)]
        ? { ...iss, status: 'ignored' as const }
        : iss,
    );
    const reconciledAi = reconcileAiIssuesAfterEdit(
      state.issues.filter((i) => i.source === 'ai'),
      recordsMap,
      editedIds,
    );

    set({
      records: nextRecords,
      issues: [...freshLocal, ...reconciledAi],
      undoStack: nextUndoStack,
    });

    return { fixedRecords, totalFixedItems };
  },

  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: DEFAULT_FILTERS }),
  toggleWhitespaceMarkers: () => set((s) => ({ showWhitespaceMarkers: !s.showWhitespaceMarkers })),
  markRecordCopied: (recordId) =>
    set((s) => ({ copiedRecordIds: { ...s.copiedRecordIds, [recordId]: true } })),
  clearSession: () =>
    set({
      sheet: null,
      baselineSheet: null,
      baselineTextByRecordId: {},
      records: [],
      issues: [],
      ignoredSignatures: {},
      filters: DEFAULT_FILTERS,
      undoStack: {},
      copiedRecordIds: {},
    }),
}));
