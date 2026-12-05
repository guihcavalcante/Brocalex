export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'sinapse_theme_v1';

export function resolveInitialTheme(
  storedValue: string | null | undefined,
  prefersDark: boolean,
): ThemeMode {
  if (storedValue === 'light' || storedValue === 'dark') {
    return storedValue;
  }
  return prefersDark ? 'dark' : 'light';
}

export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export function loadThemeFromBrowser(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'light';
  }
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const prefersDark = Boolean(
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  return resolveInitialTheme(stored, prefersDark);
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}
