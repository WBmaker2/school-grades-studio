import { create } from 'zustand';
import {
  clearAuditSessionAsync,
  loadAuditPersistPref,
  loadAuditSessionAsync,
  restoreSheetFromPersisted,
  saveAuditPersistPref,
  saveAuditSessionAsync,
} from '../utils/auditSessionDb';
import { compareSemesterSheets } from '../utils/semesterCompare';
import { applyIssueSuggestion, applyMechanicalAutoFixes } from '../utils/summaryAutoFix';
import {
  type LocalAuditOptions,
  runCrossRecordAudit,
  runLocalSummaryAudit,
  runSingleRecordAudit,
} from '../utils/summaryLocalRules';
import {
  type AuditStoreState,
  applyIgnoredFlags,
  buildPersistedAuditPayload,
  DEFAULT_AUDIT_FILTERS,
  formatHm,
  isCrossLocalIssue,
  makeIgnoreSignature,
  reconcileAiIssuesAfterEdit,
} from './auditStoreHelpers';

const CROSS_AUDIT_DEBOUNCE_MS = 350;
const PERSIST_DEBOUNCE_MS = 600;

let crossAuditTimer: number | null = null;
let persistTimer: number | null = null;

export const useAuditStore = create<AuditStoreState>((set, get) => {
  const cancelTimers = () => {
    if (typeof window === 'undefined') return;
    if (crossAuditTimer !== null) {
      window.clearTimeout(crossAuditTimer);
      crossAuditTimer = null;
    }
    if (persistTimer !== null) {
      window.clearTimeout(persistTimer);
      persistTimer = null;
    }
  };

  const schedulePersist = () => {
    if (typeof window === 'undefined') return;
    if (persistTimer !== null) window.clearTimeout(persistTimer);
    persistTimer = window.setTimeout(async () => {
      persistTimer = null;
      const state = get();
      if (!state.sheet || !state.persistenceEnabled || state.isPublicPcRestricted) return;
      const now = new Date();
      const res = await saveAuditSessionAsync(
        buildPersistedAuditPayload({
          now,
          sheet: state.sheet,
          baselineSheet: state.baselineSheet,
          baselineTextByRecordId: state.baselineTextByRecordId,
          records: state.records,
          issues: state.issues,
          ignoredSignatures: state.ignoredSignatures,
          copiedRecordIds: state.copiedRecordIds,
        }),
      );
      if (res.ok) {
        set({ lastSavedAt: formatHm(now) });
      }
    }, PERSIST_DEBOUNCE_MS);
  };

  const scheduleCrossAudit = (options: LocalAuditOptions) => {
    if (typeof window === 'undefined') return;
    if (crossAuditTimer !== null) window.clearTimeout(crossAuditTimer);
    crossAuditTimer = window.setTimeout(() => {
      crossAuditTimer = null;
      const state = get();
      if (state.records.length === 0) return;
      const freshCross = applyIgnoredFlags(
        runCrossRecordAudit(state.records, {
          ...options,
          baselineRecords: state.baselineSheet?.records,
        }),
        state.ignoredSignatures,
      );
      const nonCross = state.issues.filter((i) => !isCrossLocalIssue(i));
      set({ issues: [...nonCross, ...freshCross] });
      schedulePersist();
    }, CROSS_AUDIT_DEBOUNCE_MS);
  };

  const applyIncrementalEdit = (
    recordId: string,
    nextText: string,
    options: LocalAuditOptions,
    nextUndoStack: Record<string, string[]>,
  ) => {
    const state = get();
    const nextRecords = state.records.map((r) =>
      r.id === recordId ? { ...r, currentText: nextText } : r,
    );
    const updatedRecord = nextRecords.find((r) => r.id === recordId);
    if (!updatedRecord) return;

    const recordsMap = new Map(nextRecords.map((r) => [r.id, r]));
    const freshSingle = applyIgnoredFlags(
      runSingleRecordAudit(updatedRecord, {
        ...options,
        oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
      }),
      state.ignoredSignatures,
    );

    const preservedOtherSingle = state.issues.filter(
      (i) => i.source === 'local' && !isCrossLocalIssue(i) && i.recordId !== recordId,
    );
    const preservedCross = state.issues.filter((i) => isCrossLocalIssue(i));
    const reconciledAi = reconcileAiIssuesAfterEdit(
      state.issues.filter((i) => i.source === 'ai'),
      recordsMap,
      new Set([recordId]),
    );

    set({
      records: nextRecords,
      issues: [...preservedOtherSingle, ...freshSingle, ...preservedCross, ...reconciledAi],
      undoStack: nextUndoStack,
    });
    scheduleCrossAudit(options);
    schedulePersist();
  };

  return {
    sheet: null,
    baselineSheet: null,
    baselineTextByRecordId: {},
    records: [],
    issues: [],
    ignoredSignatures: {},
    filters: DEFAULT_AUDIT_FILTERS,
    showWhitespaceMarkers: true,
    undoStack: {},
    copiedRecordIds: {},

    isHydrated: false,
    persistenceEnabled: loadAuditPersistPref(),
    isPublicPcRestricted: false,
    lastSavedAt: '',

    hydrateAuditSession: async (isPublicPcMode = false) => {
      if (isPublicPcMode) {
        await clearAuditSessionAsync();
        set({ isHydrated: true, isPublicPcRestricted: true, lastSavedAt: '' });
        return;
      }
      if (!get().persistenceEnabled) {
        set({ isHydrated: true, isPublicPcRestricted: false });
        return;
      }
      const saved = await loadAuditSessionAsync();
      if (!saved || get().sheet) {
        set({ isHydrated: true, isPublicPcRestricted: false });
        return;
      }
      set({
        sheet: restoreSheetFromPersisted(saved.sheet),
        baselineSheet: saved.baselineSheet ? restoreSheetFromPersisted(saved.baselineSheet) : null,
        baselineTextByRecordId: saved.baselineTextByRecordId ?? {},
        records: saved.records,
        issues: saved.issues,
        ignoredSignatures: saved.ignoredSignatures ?? {},
        copiedRecordIds: saved.copiedRecordIds ?? {},
        isHydrated: true,
        isPublicPcRestricted: false,
        lastSavedAt: saved.savedAt ? '복원됨' : '',
      });
    },

    setPersistenceEnabled: (enabled) => {
      saveAuditPersistPref(enabled);
      set({ persistenceEnabled: enabled });
      if (!enabled) {
        if (typeof window !== 'undefined' && persistTimer !== null) {
          window.clearTimeout(persistTimer);
          persistTimer = null;
        }
        void clearAuditSessionAsync();
        set({ lastSavedAt: '' });
      } else {
        schedulePersist();
      }
    },

    enforcePublicPcMode: (isPublicPcMode) => {
      set({ isPublicPcRestricted: isPublicPcMode });
      if (isPublicPcMode) {
        if (typeof window !== 'undefined' && persistTimer !== null) {
          window.clearTimeout(persistTimer);
          persistTimer = null;
        }
        void clearAuditSessionAsync();
        set({ lastSavedAt: '' });
      } else if (get().persistenceEnabled && get().sheet) {
        schedulePersist();
      }
    },

    loadParsedSheet: (parsed, options) => {
      cancelTimers();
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
        filters: DEFAULT_AUDIT_FILTERS,
        undoStack: {},
        copiedRecordIds: {},
      });
      schedulePersist();
    },

    loadBaselineSheet: (baseline, options) => {
      const state = get();
      const cmp = compareSemesterSheets(baseline.records, state.records);
      const aiIssues = state.issues.filter((i) => i.source === 'ai');
      const freshLocal = applyIgnoredFlags(
        runLocalSummaryAudit(state.records, {
          ...options,
          oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
          baselineRecords: baseline.records,
        }),
        state.ignoredSignatures,
      );
      set({
        baselineSheet: baseline,
        baselineTextByRecordId: cmp.baselineTextByRecordId,
        issues: [...freshLocal, ...aiIssues],
      });
      schedulePersist();
      return { matchedCount: cmp.matchedCount, copyPasteCount: cmp.copyPasteCount };
    },

    clearBaselineSheet: (options) => {
      const state = get();
      const aiIssues = state.issues.filter((i) => i.source === 'ai');
      const freshLocal = applyIgnoredFlags(
        runLocalSummaryAudit(state.records, {
          ...options,
          oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
        }),
        state.ignoredSignatures,
      );
      set({
        baselineSheet: null,
        baselineTextByRecordId: {},
        issues: [...freshLocal, ...aiIssues],
      });
      schedulePersist();
    },

    rerunLocalAudit: (options) => {
      const { sheet, baselineSheet, records, issues, ignoredSignatures } = get();
      if (records.length === 0) return;
      const aiIssues = issues.filter((i) => i.source === 'ai');
      const freshLocal = applyIgnoredFlags(
        runLocalSummaryAudit(records, {
          ...options,
          oneShotNameLeaks: sheet?.oneShotNameLeaks,
          baselineRecords: baselineSheet?.records,
        }),
        ignoredSignatures,
      );
      set({ issues: [...freshLocal, ...aiIssues] });
      schedulePersist();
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
        const taggedAi = applyIgnoredFlags(aiIssues, state.ignoredSignatures);
        return {
          records: nextRecords,
          issues: [...preservedIssues, ...taggedAi],
        };
      });
      schedulePersist();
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
      applyIncrementalEdit(recordId, nextText, options, nextUndoStack);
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
      applyIncrementalEdit(recordId, previousText, options, nextUndoStack);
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
      if (issue.source === 'ai') {
        set((s) => ({
          issues: s.issues.map((i) => (i.id === issueId ? { ...i, status: 'fixed' } : i)),
        }));
        schedulePersist();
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
      schedulePersist();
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
      schedulePersist();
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
      const freshLocal = applyIgnoredFlags(
        runLocalSummaryAudit(nextRecords, {
          ...options,
          oneShotNameLeaks: state.sheet?.oneShotNameLeaks,
          baselineRecords: state.baselineSheet?.records,
        }),
        state.ignoredSignatures,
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
      schedulePersist();

      return { fixedRecords, totalFixedItems };
    },

    setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
    resetFilters: () => set({ filters: DEFAULT_AUDIT_FILTERS }),
    toggleWhitespaceMarkers: () => set((s) => ({ showWhitespaceMarkers: !s.showWhitespaceMarkers })),
    markRecordCopied: (recordId) => {
      set((s) => ({ copiedRecordIds: { ...s.copiedRecordIds, [recordId]: true } }));
      schedulePersist();
    },
    clearSession: () => {
      cancelTimers();
      void clearAuditSessionAsync();
      set({
        sheet: null,
        baselineSheet: null,
        baselineTextByRecordId: {},
        records: [],
        issues: [],
        ignoredSignatures: {},
        filters: DEFAULT_AUDIT_FILTERS,
        undoStack: {},
        copiedRecordIds: {},
        lastSavedAt: '',
      });
    },
  };
});
