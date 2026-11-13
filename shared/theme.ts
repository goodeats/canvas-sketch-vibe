/** Signed-in theme choice. Missing or unknown cookies mean `system`. */

export type ThemeChoice = 'light' | 'dark' | 'system';

export function readThemeChoice(cookieHeader: string | null | undefined): ThemeChoice {
  const value = readCookie(cookieHeader, 'theme');
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return 'system';
}

/** Sidebar cookie is `true` or `false`. Missing means expanded. */
export function readSidebarOpen(cookieHeader: string | null | undefined): boolean {
  return readCookie(cookieHeader, 'sidebar_state') !== 'false';
}

export function themeClassName(theme: ThemeChoice): 'light' | 'dark' | undefined {
  if (theme === 'light') return 'light';
  if (theme === 'dark') return 'dark';
  return undefined;
}

/**
 * First child of `<head>`. Applies `.dark` before first paint when the choice is
 * `system`, and follows later OS changes. Explicit light/dark are already on `<html>`.
 */
export const themeBootScript = `(function(){try{var root=document.documentElement;var theme=root.getAttribute("data-theme");var media=window.matchMedia("(prefers-color-scheme: dark)");var apply=function(){if(theme!=="system")return;root.classList.toggle("dark",media.matches);};apply();media.addEventListener("change",apply);}catch(e){}})();`;

function readCookie(cookieHeader: string | null | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return undefined;
}
