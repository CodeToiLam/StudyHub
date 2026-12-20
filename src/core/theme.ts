import { useCallback, useEffect, useState } from 'react';
import { readStorage, writeStorage } from './storage';
import type { ThemeMode } from './types';

const THEME_KEY = 'studyhub_theme_v1';

function loadInitialTheme(): ThemeMode {
  const stored =
    readStorage(THEME_KEY) ??
    readStorage('luyende_theme_v1') ??
    readStorage('lingodesk_theme_v1');
  if (stored === 'dark' || stored === 'light') return stored;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function useSharedTheme() {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    writeStorage(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, setTheme, toggleTheme };
}
