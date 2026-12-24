import type { EvalItem, LevelDef, LevelId3, LevelId4, LevelId5, LevelMode } from '../types/domain';

export const LEVELS_5: LevelId5[] = ['A', 'B', 'C', 'D', 'E'];
export const LEVELS_4: LevelId4[] = ['매우잘함', '잘함', '보통', '노력요함'];
export const LEVELS_3: LevelId3[] = ['상', '중', '하'];
export const MAX_EVAL_ITEMS = 6;
export const LEVEL_PREFERENCE_STORAGE_KEY = 'vibehong_level_pref_v1';

export interface SavedLevelPreference {
  mode: LevelMode;
  names: Record<string, string>;
}

export function loadSavedLevelPreference(): SavedLevelPreference | null {
  try {
    const raw = localStorage.getItem(LEVEL_PREFERENCE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLevelPreference>;
    if (!parsed || (parsed.mode !== '3' && parsed.mode !== '4' && parsed.mode !== '5')) {
      return null;
    }
    const names: Record<string, string> = {};
    if (parsed.names && typeof parsed.names === 'object') {
      for (const [k, v] of Object.entries(parsed.names)) {
        if (typeof v === 'string' && v.trim()) {
          names[k] = v.trim();
        }
      }
    }
    return { mode: parsed.mode, names };
  } catch {
    return null;
  }
}

export function saveLevelPreference(mode: LevelMode, names: Record<string, string>): void {
  try {
    const sanitized: Record<string, string> = {};
    for (const [k, v] of Object.entries(names)) {
      if (typeof v === 'string') sanitized[k] = v.trim();
    }
    localStorage.setItem(
      LEVEL_PREFERENCE_STORAGE_KEY,
      JSON.stringify({ mode, names: sanitized } satisfies SavedLevelPreference),
    );
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_LEVEL_COUNTS: Record<string, number> = {
  A: 4,
  B: 6,
  C: 6,
  D: 4,
  E: 2,
  매우잘함: 5,
  잘함: 10,
  보통: 5,
  노력요함: 2,
  상: 7,
  중: 10,
  하: 5,
};

export const DEFAULT_LEVEL_POSITIONS: Record<string, string> = {
  A: '',
  B: '',
  C: '',
  D: '',
  E: '',
  매우잘함: '',
  잘함: '',
  보통: '',
  노력요함: '',
  상: '',
  중: '',
  하: '',
};

export function createDefaultLevelNames(): Record<string, string> {
  return Object.fromEntries([...LEVELS_5, ...LEVELS_4, ...LEVELS_3].map((id) => [id, id]));
}

export function buildLevelDef(mode: LevelMode, names: Record<string, string>): LevelDef {
  const ids = mode === '3' ? [...LEVELS_3] : mode === '5' ? [...LEVELS_5] : [...LEVELS_4];
  const labels: Record<string, string> = {};
  ids.forEach((id) => {
    labels[id] = (names[id] || id).trim() || id;
  });
  return { mode, ids, labels };
}

export function makeEvalItem(subject = '국어'): EvalItem {
  return {
    id: `eval_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    subject,
    topic: '',
    achievementStandard: '',
    manualStandard: '',
    counts: { ...DEFAULT_LEVEL_COUNTS },
    specificPositions: { ...DEFAULT_LEVEL_POSITIONS },
  };
}

export function evalItemHasContent(item: EvalItem): boolean {
  return Boolean(
    item.topic.trim() ||
      item.achievementStandard.trim() ||
      item.manualStandard.trim() ||
      item.performancePlanContext?.trim(),
  );
}

export function sumLevelCounts(counts: Record<string, number>, def: LevelDef): number {
  return def.ids.reduce((acc, id) => acc + Math.max(0, Number(counts[id]) || 0), 0);
}

export interface CountChunk {
  counts: Record<string, number>;
  size: number;
}

export function splitCountsIntoChunks(
  counts: Record<string, number>,
  def: LevelDef,
  chunkSize: number,
): CountChunk[] {
  const queue: string[] = [];
  def.ids.forEach((id) => {
    const c = Math.max(0, Number(counts[id]) || 0);
    for (let i = 0; i < c; i++) queue.push(id);
  });

  const chunks: CountChunk[] = [];
  for (let i = 0; i < queue.length; i += chunkSize) {
    const slice = queue.slice(i, i + chunkSize);
    const map: Record<string, number> = {};
    def.ids.forEach((id) => {
      map[id] = 0;
    });
    slice.forEach((id) => {
      map[id] += 1;
    });
    chunks.push({ counts: map, size: slice.length });
  }
  return chunks;
}

export function levelTone(levelKey: string): string {
  switch (levelKey) {
    case '매우잘함':
    case '상':
    case 'A':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200';
    case '잘함':
    case '중':
    case 'B':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200';
    case '보통':
    case 'C':
      return 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200';
    case '노력요함':
    case '하':
    case 'D':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200';
    case 'E':
      return 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200';
    case '추가생성':
      return 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200';
    default:
      return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
  }
}
