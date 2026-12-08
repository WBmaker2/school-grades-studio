// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemoSummarySheet } from '../utils/summaryParser';

const memIdb = new Map<string, unknown>();

vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => memIdb.get(key)),
  set: vi.fn(async (key: string, val: unknown) => {
    memIdb.set(key, val);
  }),
  del: vi.fn(async (key: string) => {
    memIdb.delete(key);
  }),
}));

import { useAuditStore } from '../stores/useAuditStore';
import {
  clearAuditSessionAsync,
  loadAuditSessionAsync,
  saveAuditSessionAsync,
  stripRawTablesForStorage,
} from '../utils/auditSessionDb';

describe('Audit session IndexedDB persistence & public PC security guard', () => {
  beforeEach(() => {
    memIdb.clear();
    localStorage.clear();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {},
      configurable: true,
      writable: true,
    });
    useAuditStore.getState().clearSession();
    useAuditStore.setState({ persistenceEnabled: true, isPublicPcRestricted: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    useAuditStore.getState().clearSession();
  });

  it('strips sanitizedRawTables and saves/loads/clears anonymized audit session', async () => {
    const demo = {
      ...buildDemoSummarySheet(),
      sanitizedRawTables: [[['번호', '국어'], ['1', '테스트']]],
    };
    const meta = stripRawTablesForStorage(demo);
    expect('sanitizedRawTables' in meta).toBe(false);

    const savedRes = await saveAuditSessionAsync({
      version: 1,
      savedAt: new Date().toISOString(),
      sheet: meta,
      baselineSheet: null,
      baselineTextByRecordId: {},
      records: demo.records,
      issues: [],
      ignoredSignatures: {},
      copiedRecordIds: { demo_s01_국어: true },
    });
    expect(savedRes.ok).toBe(true);

    const loaded = await loadAuditSessionAsync();
    expect(loaded).not.toBeNull();
    expect(loaded?.sheet.fileName).toBe(demo.fileName);
    expect(loaded?.copiedRecordIds).toEqual({ demo_s01_국어: true });

    await clearAuditSessionAsync();
    expect(await loadAuditSessionAsync()).toBeNull();
  });

  it('hydrates persisted audit session in normal mode and purges it in public PC mode', async () => {
    vi.useFakeTimers();
    const demo = buildDemoSummarySheet();
    useAuditStore.getState().loadParsedSheet(demo, { gradeLevel: 5 });

    // 600ms 디바운스 후 IndexedDB 저장 완료
    await vi.advanceTimersByTimeAsync(700);
    const saved = await loadAuditSessionAsync();
    expect(saved).not.toBeNull();
    expect(saved?.records.length).toBe(demo.records.length);

    // 메모리 초기화 후 복원
    useAuditStore.setState({
      sheet: null,
      records: [],
      issues: [],
      isHydrated: false,
      lastSavedAt: '',
    });
    await useAuditStore.getState().hydrateAuditSession(false);
    expect(useAuditStore.getState().sheet?.fileName).toBe(demo.fileName);
    expect(useAuditStore.getState().records.length).toBe(demo.records.length);

    // 공용 PC 보안 모드 전환 시 IndexedDB 저장본 즉시 파기
    useAuditStore.getState().enforcePublicPcMode(true);
    await Promise.resolve();
    expect(useAuditStore.getState().isPublicPcRestricted).toBe(true);
    expect(await loadAuditSessionAsync()).toBeNull();
  });
});
