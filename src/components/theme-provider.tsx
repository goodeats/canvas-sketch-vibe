import type { ThemeChoice } from '@shared/theme';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';

type ThemeContextValue = {
  theme: ThemeChoice;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemeChoice) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const YEAR_SECONDS = 31_536_000;

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement;
  const dark = theme === 'dark' || (theme === 'system' && systemPrefersDark());
  root.dataset.theme = theme;
  root.classList.toggle('dark', dark);
  root.classList.toggle('light', theme === 'light');
  if (theme !== 'light') root.classList.remove('light');
  return dark ? 'dark' : 'light';
}

function writeThemeCookie(theme: ThemeChoice) {
  const secure = import.meta.env.PROD ? '; Secure' : '';
  document.cookie = `theme=${theme}; Path=/; Max-Age=${YEAR_SECONDS}; SameSite=Lax${secure}`;
}

export function ThemeProvider({ theme: initial, children }: { theme: ThemeChoice; children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(initial);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(initial === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setResolvedTheme(applyTheme(theme));
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [theme]);

  const setTheme = useCallback((next: ThemeChoice) => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    writeThemeCookie(next);
    setResolvedTheme(applyTheme(next));
    setThemeState(next);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('theme-switching'));
    });
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used within ThemeProvider');
  return value;
}
