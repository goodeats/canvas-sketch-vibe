/** Signed-in theme choice. Missing or unknown cookies mean `system`. */

export type ThemeChoice = 'light' | 'dark' | 'system';

export function readThemeChoice(cookieHeader: string | null | undefined): ThemeChoice {
  const value = readCookie(cookieHeader, 'theme');
  if (value === 'light' || value === 'dark' || value === 'system') return value;
  return 'system';
}

/** Docked left nav. `true` or `false`. Missing means expanded. */
export const SIDEBAR_STATE_COOKIE = 'sidebar_state';

/** Docked right context panel. Missing means the page picks the default. */
export const PANEL_RIGHT_COOKIE = 'panel_right_state';

/** Matches the shadcn sidebar cookie (7 days). */
export const PANEL_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/** Sidebar cookie is `true` or `false`. Missing means expanded. */
export function readSidebarOpen(cookieHeader: string | null | undefined): boolean {
  return readCookie(cookieHeader, SIDEBAR_STATE_COOKIE) !== 'false';
}

/**
 * Right panel cookie is `true` or `false`.
 * `null` means unset, so the page default applies (detail opens, other pages stay closed).
 */
export function readPanelRightOpen(cookieHeader: string | null | undefined): boolean | null {
  const value = readCookie(cookieHeader, PANEL_RIGHT_COOKIE);
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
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
