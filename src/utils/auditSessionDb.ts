import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';
import { AUDIT_PERSIST_PREF_KEY, AUDIT_SESSION_IDB_KEY } from '../data/models';
import type { AuditIssue, ParsedSummarySheet, SummarySheetRecord } from '../types/audit';

export type PersistedSummarySheetMeta = Omit<ParsedSummarySheet, 'sanitizedRawTables'>;

export interface PersistedAuditSessionV1 {
  version: 1;
  savedAt: string;
  sheet: PersistedSummarySheetMeta;
  baselineSheet: PersistedSummarySheetMeta | null;
  baselineTextByRecordId: Record<string, string>;
  records: SummarySheetRecord[];
  issues: AuditIssue[];
  ignoredSignatures: Record<string, boolean>;
  copiedRecordIds: Record<string, boolean>;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

export function stripRawTablesForStorage(sheet: ParsedSummarySheet): PersistedSummarySheetMeta {
  const { sanitizedRawTables: _omitted, ...rest } = sheet;
  return rest;
}

export function restoreSheetFromPersisted(meta: PersistedSummarySheetMeta): ParsedSummarySheet {
  return {
    ...meta,
    sanitizedRawTables: [],
  };
}

export function loadAuditPersistPref(): boolean {
  try {
    return localStorage.getItem(AUDIT_PERSIST_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function saveAuditPersistPref(enabled: boolean): void {
  try {
    localStorage.setItem(AUDIT_PERSIST_PREF_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export async function loadAuditSessionAsync(): Promise<PersistedAuditSessionV1 | null> {
  if (!hasIndexedDb()) return null;
  try {
    const saved = await idbGet<PersistedAuditSessionV1>(AUDIT_SESSION_IDB_KEY);
    if (
      saved &&
      saved.version === 1 &&
      saved.sheet &&
      Array.isArray(saved.records) &&
      saved.records.length > 0
    ) {
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function saveAuditSessionAsync(
  session: PersistedAuditSessionV1,
): Promise<{ ok: boolean; error?: string }> {
  if (!hasIndexedDb()) {
    return { ok: false, error: 'IndexedDB를 사용할 수 없는 환경입니다.' };
  }
  try {
    await idbSet(AUDIT_SESSION_IDB_KEY, session);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '검수 세션 임시저장에 실패했습니다.',
    };
  }
}

export async function clearAuditSessionAsync(): Promise<void> {
  if (!hasIndexedDb()) return;
  try {
    await idbDel(AUDIT_SESSION_IDB_KEY);
  } catch {
    // ignore
  }
}
