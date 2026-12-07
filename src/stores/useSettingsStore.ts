import { create } from 'zustand';
import type { ApiKeyStorageMode, CustomCurriculumEntry } from '../types/domain';
import type { AuditConsistencyRule, CustomNeisRule } from '../types/neis';
import {
  loadApiKeyStorageMode,
  loadFavoriteStandards,
  loadSavedApiKey,
  persistApiKey,
  saveFavoriteStandards,
} from '../utils/storage';
import {
  loadAuditConsistencyRulesAsync,
  loadCustomRulesAsync,
  loadCustomStandardsAsync,
  saveAuditConsistencyRulesAsync,
  saveCustomRulesAsync,
  saveCustomStandardsAsync,
} from '../utils/storageDb';
import { broadcastTabSync } from '../utils/tabSync';

export type FontScaleMode = 'normal' | 'large';
const FONT_SCALE_KEY = 'vibehong_font_scale_v1';
const COACH_ENABLED_KEY = 'vibehong_coach_enabled_v1';

function loadFontScale(): FontScaleMode {
  try {
    return localStorage.getItem(FONT_SCALE_KEY) === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
}

function loadCoachEnabled(): boolean {
  try {
    const raw = localStorage.getItem(COACH_ENABLED_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

interface SettingsStoreState {
  apiKey: string;
  apiKeyMode: ApiKeyStorageMode;
  customRules: CustomNeisRule[];
  auditConsistencyRules: AuditConsistencyRule[];
  customStandards: CustomCurriculumEntry[];
  favoriteStandards: string[];
  fontScale: FontScaleMode;
  coachEnabled: boolean;

  hydrateSettings: () => Promise<void>;
  saveApiKey: (key: string, mode?: ApiKeyStorageMode) => void;
  setApiKeyMode: (mode: ApiKeyStorageMode) => void;
  toggleFontScale: () => void;
  toggleCoachEnabled: () => void;

  addCustomRule: (rule: Omit<CustomNeisRule, 'id'>) => void;
  removeCustomRule: (id: string) => void;
  mergeCustomRules: (rules: CustomNeisRule[]) => void;

  addAuditConsistencyRule: (rule: Omit<AuditConsistencyRule, 'id'>) => void;
  removeAuditConsistencyRule: (id: string) => void;
  mergeAuditConsistencyRules: (rules: AuditConsistencyRule[]) => void;

  addCustomStandard: (entry: Omit<CustomCurriculumEntry, 'id'>) => void;
  removeCustomStandard: (id: string) => void;
  mergeCustomStandards: (entries: CustomCurriculumEntry[]) => void;

  toggleFavoriteStandard: (code: string) => void;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  apiKey: loadSavedApiKey(),
  apiKeyMode: loadApiKeyStorageMode(),
  customRules: [],
  auditConsistencyRules: [],
  customStandards: [],
  favoriteStandards: loadFavoriteStandards(),
  fontScale: loadFontScale(),
  coachEnabled: loadCoachEnabled(),

  hydrateSettings: async () => {
    const [rules, consistencyRules, standards] = await Promise.all([
      loadCustomRulesAsync(),
      loadAuditConsistencyRulesAsync(),
      loadCustomStandardsAsync(),
    ]);
    set({ customRules: rules, auditConsistencyRules: consistencyRules, customStandards: standards });
  },

  toggleFontScale: () => {
    const next: FontScaleMode = get().fontScale === 'normal' ? 'large' : 'normal';
    try {
      localStorage.setItem(FONT_SCALE_KEY, next);
    } catch {
      // ignore
    }
    set({ fontScale: next });
  },

  toggleCoachEnabled: () => {
    const next = !get().coachEnabled;
    try {
      localStorage.setItem(COACH_ENABLED_KEY, String(next));
    } catch {
      // ignore
    }
    set({ coachEnabled: next });
  },

  saveApiKey: (key, mode) => {
    const nextMode = mode ?? get().apiKeyMode;
    const trimmed = key.trim();
    persistApiKey(trimmed, nextMode);
    set({ apiKey: trimmed, apiKeyMode: nextMode });
  },

  setApiKeyMode: (mode) => {
    const currentKey = get().apiKey;
    persistApiKey(currentKey, mode);
    set({ apiKeyMode: mode });
  },

  addCustomRule: (rule) => {
    const next: CustomNeisRule[] = [
      ...get().customRules,
      { ...rule, id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
    ];
    set({ customRules: next });
    void saveCustomRulesAsync(next).then(() => broadcastTabSync({ type: 'settings-updated' }));
  },

  removeCustomRule: (id) => {
    const next = get().customRules.filter((r) => r.id !== id);
    set({ customRules: next });
    void saveCustomRulesAsync(next).then(() => broadcastTabSync({ type: 'settings-updated' }));
  },

  mergeCustomRules: (incoming) => {
    if (!incoming.length) return;
    const existingKeys = new Set(get().customRules.map((r) => r.keyword.trim().toLowerCase()));
    const toAdd = incoming.filter((r) => !existingKeys.has(r.keyword.trim().toLowerCase()));
    if (!toAdd.length) return;
    const next = [...get().customRules, ...toAdd];
    set({ customRules: next });
    void saveCustomRulesAsync(next);
  },

  addAuditConsistencyRule: (rule) => {
    const next: AuditConsistencyRule[] = [
      ...get().auditConsistencyRules,
      { ...rule, id: `ac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
    ];
    set({ auditConsistencyRules: next });
    void saveAuditConsistencyRulesAsync(next).then(() =>
      broadcastTabSync({ type: 'settings-updated' }),
    );
  },

  removeAuditConsistencyRule: (id) => {
    const next = get().auditConsistencyRules.filter((r) => r.id !== id);
    set({ auditConsistencyRules: next });
    void saveAuditConsistencyRulesAsync(next).then(() =>
      broadcastTabSync({ type: 'settings-updated' }),
    );
  },

  mergeAuditConsistencyRules: (incoming) => {
    if (!incoming.length) return;
    const existingKeys = new Set(
      get().auditConsistencyRules.map((r) => r.preferredTerm.trim().toLowerCase()),
    );
    const toAdd = incoming.filter((r) => !existingKeys.has(r.preferredTerm.trim().toLowerCase()));
    if (!toAdd.length) return;
    const next = [...get().auditConsistencyRules, ...toAdd];
    set({ auditConsistencyRules: next });
    void saveAuditConsistencyRulesAsync(next);
  },

  addCustomStandard: (entry) => {
    const next: CustomCurriculumEntry[] = [
      ...get().customStandards,
      {
        ...entry,
        id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        standard: { ...entry.standard, isCustom: true },
      },
    ];
    set({ customStandards: next });
    void saveCustomStandardsAsync(next);
  },

  removeCustomStandard: (id) => {
    const next = get().customStandards.filter((c) => c.id !== id);
    set({ customStandards: next });
    void saveCustomStandardsAsync(next);
  },

  mergeCustomStandards: (incoming) => {
    if (!incoming.length) return;
    const existingCodes = new Set(
      get().customStandards.map((c) => `${c.gradeGroup}:${c.subject}:${c.standard.code}`),
    );
    const toAdd = incoming.filter(
      (c) => !existingCodes.has(`${c.gradeGroup}:${c.subject}:${c.standard.code}`),
    );
    if (!toAdd.length) return;
    const next = [...get().customStandards, ...toAdd];
    set({ customStandards: next });
    void saveCustomStandardsAsync(next);
  },

  toggleFavoriteStandard: (code) => {
    const prev = get().favoriteStandards;
    const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
    saveFavoriteStandards(next);
    set({ favoriteStandards: next });
  },
}));
