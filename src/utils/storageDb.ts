import { get as idbGet, set as idbSet } from 'idb-keyval';
import {
  AUDIT_CONSISTENCY_RULES_IDB_KEY,
  CUSTOM_RULES_IDB_KEY,
  CUSTOM_STANDARDS_IDB_KEY,
  PROJECTS_IDB_KEY,
  PROJECTS_STORAGE_KEY,
} from '../data/models';
import type { CustomCurriculumEntry, ProjectStoreV3 } from '../types/domain';
import type { AuditConsistencyRule, CustomNeisRule } from '../types/neis';
import { createDefaultProjectStore, loadProjectStore, saveProjectStore } from './storage';

export interface StorageUsageSummary {
  backend: 'indexeddb' | 'localstorage';
  usedBytes: number;
  quotaBytes: number | null;
  percent: number | null;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

/**
 * IndexedDB에서 프로젝트 스토어 로드 (최초 실행 시 localStorage v3에서 자동 무손실 마이그레이션)
 */
export async function loadProjectStoreAsync(): Promise<{
  store: ProjectStoreV3;
  backend: 'indexeddb' | 'localstorage';
}> {
  if (hasIndexedDb()) {
    try {
      const saved = await idbGet<ProjectStoreV3>(PROJECTS_IDB_KEY);
      if (saved && Array.isArray(saved.slots) && saved.slots.length > 0) {
        return { store: saved, backend: 'indexeddb' };
      }
      // IndexedDB가 비어 있으면 localStorage(v3 또는 v2)에서 자동 마이그레이션
      const migrated = loadProjectStore();
      await idbSet(PROJECTS_IDB_KEY, migrated);
      return { store: migrated, backend: 'indexeddb' };
    } catch {
      // IDB 차단(프라이빗 모드 등) 시 localStorage 폴백
    }
  }
  return { store: loadProjectStore(), backend: 'localstorage' };
}

/**
 * 프로젝트 스토어 비동기 저장 (IndexedDB 우선, 실패 시 localStorage 폴백)
 * 레거시 WORKSPACE_STORAGE_KEY 중복 쓰기를 하지 않음
 */
export async function saveProjectStoreAsync(
  store: ProjectStoreV3,
): Promise<{ ok: boolean; backend: 'indexeddb' | 'localstorage'; error?: string }> {
  if (hasIndexedDb()) {
    try {
      await idbSet(PROJECTS_IDB_KEY, store);
      return { ok: true, backend: 'indexeddb' };
    } catch (err) {
      const fallbackOk = saveProjectStore(store);
      if (fallbackOk) return { ok: true, backend: 'localstorage' };
      return {
        ok: false,
        backend: 'indexeddb',
        error: err instanceof Error ? err.message : '브라우저 저장 공간이 부족합니다.',
      };
    }
  }

  const ok = saveProjectStore(store);
  return ok
    ? { ok: true, backend: 'localstorage' }
    : {
        ok: false,
        backend: 'localstorage',
        error: '브라우저 저장 공간(5MB)이 가득 찼습니다. JSON 백업 후 불필요한 슬롯을 정리해주세요.',
      };
}

export async function getStorageUsageSummary(
  store: ProjectStoreV3,
  backend: 'indexeddb' | 'localstorage',
): Promise<StorageUsageSummary> {
  const serializedBytes = new TextEncoder().encode(JSON.stringify(store)).length;
  if (backend === 'indexeddb' && typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const quota = est.quota ?? null;
      const used = Math.max(serializedBytes, est.usage ?? 0);
      const percent = quota && quota > 0 ? Math.min(100, Math.round((used / quota) * 1000) / 10) : null;
      return { backend, usedBytes: serializedBytes, quotaBytes: quota, percent };
    } catch {
      // ignore
    }
  }

  const fallbackQuota = 5 * 1024 * 1024;
  return {
    backend,
    usedBytes: serializedBytes,
    quotaBytes: fallbackQuota,
    percent: Math.min(100, Math.round((serializedBytes / fallbackQuota) * 1000) / 10),
  };
}

export async function loadCustomRulesAsync(): Promise<CustomNeisRule[]> {
  if (hasIndexedDb()) {
    try {
      const saved = await idbGet<CustomNeisRule[]>(CUSTOM_RULES_IDB_KEY);
      if (Array.isArray(saved)) return saved;
    } catch {
      // fallback
    }
  }
  try {
    const raw = localStorage.getItem(CUSTOM_RULES_IDB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCustomRulesAsync(rules: CustomNeisRule[]): Promise<void> {
  if (hasIndexedDb()) {
    try {
      await idbSet(CUSTOM_RULES_IDB_KEY, rules);
      return;
    } catch {
      // fallback
    }
  }
  try {
    localStorage.setItem(CUSTOM_RULES_IDB_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export async function loadCustomStandardsAsync(): Promise<CustomCurriculumEntry[]> {
  if (hasIndexedDb()) {
    try {
      const saved = await idbGet<CustomCurriculumEntry[]>(CUSTOM_STANDARDS_IDB_KEY);
      if (Array.isArray(saved)) return saved;
    } catch {
      // fallback
    }
  }
  try {
    const raw = localStorage.getItem(CUSTOM_STANDARDS_IDB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveCustomStandardsAsync(entries: CustomCurriculumEntry[]): Promise<void> {
  if (hasIndexedDb()) {
    try {
      await idbSet(CUSTOM_STANDARDS_IDB_KEY, entries);
      return;
    } catch {
      // fallback
    }
  }
  try {
    localStorage.setItem(CUSTOM_STANDARDS_IDB_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export async function loadAuditConsistencyRulesAsync(): Promise<AuditConsistencyRule[]> {
  if (hasIndexedDb()) {
    try {
      const saved = await idbGet<AuditConsistencyRule[]>(AUDIT_CONSISTENCY_RULES_IDB_KEY);
      if (Array.isArray(saved)) return saved;
    } catch {
      // fallback
    }
  }
  try {
    const raw = localStorage.getItem(AUDIT_CONSISTENCY_RULES_IDB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveAuditConsistencyRulesAsync(
  rules: AuditConsistencyRule[],
): Promise<void> {
  if (hasIndexedDb()) {
    try {
      await idbSet(AUDIT_CONSISTENCY_RULES_IDB_KEY, rules);
      return;
    } catch {
      // fallback
    }
  }
  try {
    localStorage.setItem(AUDIT_CONSISTENCY_RULES_IDB_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export function loadInitialSyncStore(): ProjectStoreV3 {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectStoreV3;
      if (parsed && Array.isArray(parsed.slots) && parsed.slots.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return createDefaultProjectStore(null);
}
