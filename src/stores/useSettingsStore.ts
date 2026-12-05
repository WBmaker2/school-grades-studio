import { create } from 'zustand';
import type { ApiKeyStorageMode, CustomCurriculumEntry } from '../types/domain';
import type { CustomNeisRule } from '../types/neis';
import {
  loadApiKeyStorageMode,
  loadFavoriteStandards,
  loadSavedApiKey,
  persistApiKey,
  saveFavoriteStandards,
} from '../utils/storage';
import {
  loadCustomRulesAsync,
  loadCustomStandardsAsync,
  saveCustomRulesAsync,
  saveCustomStandardsAsync,
} from '../utils/storageDb';

interface SettingsStoreState {
  apiKey: string;
  apiKeyMode: ApiKeyStorageMode;
  customRules: CustomNeisRule[];
  customStandards: CustomCurriculumEntry[];
  favoriteStandards: string[];

  hydrateSettings: () => Promise<void>;
  saveApiKey: (key: string, mode?: ApiKeyStorageMode) => void;
  setApiKeyMode: (mode: ApiKeyStorageMode) => void;

  addCustomRule: (rule: Omit<CustomNeisRule, 'id'>) => void;
  removeCustomRule: (id: string) => void;
  mergeCustomRules: (rules: CustomNeisRule[]) => void;

  addCustomStandard: (entry: Omit<CustomCurriculumEntry, 'id'>) => void;
  removeCustomStandard: (id: string) => void;
  mergeCustomStandards: (entries: CustomCurriculumEntry[]) => void;

  toggleFavoriteStandard: (code: string) => void;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  apiKey: loadSavedApiKey(),
  apiKeyMode: loadApiKeyStorageMode(),
  customRules: [],
  customStandards: [],
  favoriteStandards: loadFavoriteStandards(),

  hydrateSettings: async () => {
    const [rules, standards] = await Promise.all([
      loadCustomRulesAsync(),
      loadCustomStandardsAsync(),
    ]);
    set({ customRules: rules, customStandards: standards });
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
    void saveCustomRulesAsync(next);
  },

  removeCustomRule: (id) => {
    const next = get().customRules.filter((r) => r.id !== id);
    set({ customRules: next });
    void saveCustomRulesAsync(next);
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
