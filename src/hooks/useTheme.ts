import { useCallback, useEffect, useState } from 'react';
import { THEME_STORAGE_KEY } from '../data/models';

type StoredScheme = 'light' | 'dark' | null;

function readStoredScheme(): StoredScheme {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
    return null;
  } catch {
    return null;
  }
}

function getSystemDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(stored: StoredScheme, systemDark: boolean): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = stored ?? 'light dark';
  const resolvedDark = stored ? stored === 'dark' : systemDark;
  document.documentElement.classList.toggle('dark', resolvedDark);
}

export function useTheme() {
  const [storedScheme, setStoredScheme] = useState<StoredScheme>(() => readStoredScheme());
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemDark());

  const darkMode = storedScheme ? storedScheme === 'dark' : systemDark;

  useEffect(() => {
    applyThemeToDom(storedScheme, systemDark);
  }, [storedScheme, systemDark]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener('change', onMediaChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        setStoredScheme(readStoredScheme());
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mql.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  /**
   * 2-state toggle: flips rendered scheme; reverts to system default (removes override)
   * when the target matches the current OS preference.
   */
  const toggleDarkMode = useCallback(() => {
    const targetDark = !darkMode;
    const targetScheme: 'light' | 'dark' = targetDark ? 'dark' : 'light';
    const matchesSystem = targetDark === systemDark;

    try {
      if (matchesSystem) localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, targetScheme);
    } catch {
      // ignore storage failure
    }
    setStoredScheme(matchesSystem ? null : targetScheme);
  }, [darkMode, systemDark]);

  return { darkMode, storedScheme, toggleDarkMode };
}
