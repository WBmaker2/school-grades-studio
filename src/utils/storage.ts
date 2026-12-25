import {
  API_KEY_MODE_STORAGE_KEY,
  API_KEY_STORAGE_KEY,
  FAVORITE_STANDARDS_KEY,
  LEGACY_API_KEY_MODE_STORAGE_KEY,
  PROJECTS_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '../data/models';
import type { ApiKeyStorageMode, ProjectStoreV3, WorkspaceSnapshot } from '../types/domain';

export interface AllSlotsBackupPayload {
  kind: 'all-slots';
  version: 4;
  exportedAt: string;
  store: ProjectStoreV3;
}

export type ParsedBackupResult =
  | { kind: 'single'; snapshot: Partial<WorkspaceSnapshot> }
  | { kind: 'all-slots'; store: ProjectStoreV3 };

export function loadWorkspaceSnapshot(): Partial<WorkspaceSnapshot> | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

export function createDefaultProjectStore(legacy?: Partial<WorkspaceSnapshot> | null): ProjectStoreV3 {
  const defaultId = 'slot_default';
  return {
    version: 3,
    activeSlotId: defaultId,
    slots: [
      {
        id: defaultId,
        name: '기본 프로젝트',
        updatedAt: legacy?.savedAt || new Date().toISOString(),
        snapshot: legacy || {},
      },
    ],
  };
}

export function loadProjectStore(): ProjectStoreV3 {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectStoreV3;
      if (parsed && Array.isArray(parsed.slots) && parsed.slots.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fall through to migration
  }

  // 기존 v2 단일 워크스페이스 데이터 자동 마이그레이션
  const legacy = loadWorkspaceSnapshot();
  const initialStore = createDefaultProjectStore(legacy);
  saveProjectStore(initialStore);
  return initialStore;
}

export function saveProjectStore(store: ProjectStoreV3): boolean {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function saveWorkspaceSnapshot(snapshot: WorkspaceSnapshot): boolean {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function clearWorkspaceSnapshot(): void {
  try {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function triggerJsonDownload(payload: unknown, fileName: string): void {
  const dataStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function todayStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function exportWorkspaceJson(snapshot: WorkspaceSnapshot, slotName = '생기부백업'): void {
  const safeName = slotName.replace(/[^\w가-힣-]/g, '_');
  triggerJsonDownload(snapshot, `vibehong_${safeName}_${todayStamp()}.json`);
}

export function exportAllSlotsJson(store: ProjectStoreV3): void {
  const payload: AllSlotsBackupPayload = {
    kind: 'all-slots',
    version: 4,
    exportedAt: new Date().toISOString(),
    store,
  };
  triggerJsonDownload(payload, `vibehong_전체슬롯_${todayStamp()}.json`);
}

export async function parseWorkspaceJson(file: File): Promise<Partial<WorkspaceSnapshot>> {
  const text = await file.text();
  const data = JSON.parse(text);
  if (typeof data !== 'object' || data === null) {
    throw new Error('올바른 JSON 백업 파일이 아닙니다.');
  }
  return data as Partial<WorkspaceSnapshot>;
}

export async function parseBackupFile(file: File): Promise<ParsedBackupResult> {
  const text = await file.text();
  const data = JSON.parse(text) as Record<string, unknown>;
  if (typeof data !== 'object' || data === null) {
    throw new Error('올바른 JSON 백업 파일이 아닙니다.');
  }
  if (
    data.kind === 'all-slots' &&
    typeof data.store === 'object' &&
    data.store !== null &&
    Array.isArray((data.store as ProjectStoreV3).slots) &&
    (data.store as ProjectStoreV3).slots.length > 0
  ) {
    return { kind: 'all-slots', store: data.store as ProjectStoreV3 };
  }
  return { kind: 'single', snapshot: data as Partial<WorkspaceSnapshot> };
}

export function loadApiKeyStorageMode(): ApiKeyStorageMode {
  try {
    const mode = localStorage.getItem(API_KEY_MODE_STORAGE_KEY);
    if (mode === 'tab' || mode === 'session' || mode === 'local') return mode;
    // 예전 'local'은 직접 고른 값이 아니라 기본값이었으므로 공용 PC 보안 모드만 이어받는다.
    return localStorage.getItem(LEGACY_API_KEY_MODE_STORAGE_KEY) === 'session' ? 'session' : 'tab';
  } catch {
    return 'tab';
  }
}

export function loadSavedApiKey(): string {
  try {
    const localKey = localStorage.getItem(API_KEY_STORAGE_KEY) || '';
    if (loadApiKeyStorageMode() === 'local') return localKey;
    const sessionKey = sessionStorage.getItem(API_KEY_STORAGE_KEY) || '';
    if (localKey) {
      // 예전 기본값으로 계속 남아 있던 키는 현재 창으로 옮기고 지운다.
      if (!sessionKey) sessionStorage.setItem(API_KEY_STORAGE_KEY, localKey);
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
    return sessionKey || localKey;
  } catch {
    return '';
  }
}

export function persistApiKey(key: string, mode: ApiKeyStorageMode = loadApiKeyStorageMode()): void {
  try {
    const trimmed = key.trim();
    localStorage.setItem(API_KEY_MODE_STORAGE_KEY, mode);
    if (mode !== 'local') {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
      if (typeof sessionStorage !== 'undefined') {
        if (trimmed) sessionStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
        else sessionStorage.removeItem(API_KEY_STORAGE_KEY);
      }
    } else {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(API_KEY_STORAGE_KEY);
      }
      if (trimmed) localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
      else localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadFavoriteStandards(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITE_STANDARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveFavoriteStandards(codes: string[]): void {
  try {
    localStorage.setItem(FAVORITE_STANDARDS_KEY, JSON.stringify([...new Set(codes)]));
  } catch {
    // ignore
  }
}
