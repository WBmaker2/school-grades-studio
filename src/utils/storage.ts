import {
  API_KEY_STORAGE_KEY,
  FAVORITE_STANDARDS_KEY,
  PROJECTS_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '../data/models';
import type { ProjectStoreV3, WorkspaceSnapshot } from '../types/domain';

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
  const defaultId = 'slot_default';
  const initialStore: ProjectStoreV3 = {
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

export function exportWorkspaceJson(snapshot: WorkspaceSnapshot, slotName = '생기부백업'): void {
  const dataStr = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const safeName = slotName.replace(/[^\w가-힣-]/g, '_');
  a.href = url;
  a.download = `vibehong_${safeName}_${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseWorkspaceJson(file: File): Promise<Partial<WorkspaceSnapshot>> {
  const text = await file.text();
  const data = JSON.parse(text);
  if (typeof data !== 'object' || data === null) {
    throw new Error('올바른 JSON 백업 파일이 아닙니다.');
  }
  return data as Partial<WorkspaceSnapshot>;
}

export function loadSavedApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function persistApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    else localStorage.removeItem(API_KEY_STORAGE_KEY);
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
