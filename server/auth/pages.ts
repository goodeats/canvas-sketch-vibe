import type { ThemeChoice } from '../../shared/theme.js';

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character
  );

export const authPageHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer'
};

const lightTokens = `
    color-scheme: light;
    --background: oklch(0.985 0.003 80);
    --foreground: oklch(0.21 0.006 80);
    --card: oklch(0.995 0.002 80);
    --muted-foreground: oklch(0.48 0.008 80);
    --border: oklch(0.9 0.004 80);
    --destructive: oklch(0.53 0.2 27);
    --brand: oklch(0.5 0.13 150);
    --radius: 0.5rem;
`;

const darkTokens = `
    color-scheme: dark;
    --background: oklch(0.155 0.004 80);
    --foreground: oklch(0.95 0.004 80);
    --card: oklch(0.195 0.005 80);
    --muted-foreground: oklch(0.72 0.008 80);
    --border: oklch(1 0 0 / 10%);
    --destructive: oklch(0.7 0.19 22);
    --brand: oklch(0.76 0.15 150);
    --radius: 0.5rem;
`;

const css = `
  :root {${lightTokens}}
  @media (prefers-color-scheme: dark) {
    :root:not(.light) {${darkTokens}}
  }
  html.dark {${darkTokens}}
  html.light {${lightTokens}}
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem;
    background: var(--background);
    color: var(--foreground);
    font: 15px/1.5 ui-sans-serif, system-ui, sans-serif;
  }
  main {
    width: min(22rem, 100%); padding: 2rem 1.75rem; text-align: center;
    background: var(--card); border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.8);
    box-shadow: 0 24px 64px -24px oklch(0 0 0 / 60%);
  }
  .mark { width: 2.75rem; height: 2.75rem; margin: 0 auto 1rem; }
  h1 { margin: 0; font-size: 1.125rem; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0.25rem 0 0; color: var(--muted-foreground); font-size: 0.875rem; }
  form { margin-top: 1.5rem; position: relative; }
  .hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
  .message { min-height: 1.25rem; margin-top: 1rem; font-size: 0.8125rem; color: var(--muted-foreground); }
  .message.error { color: var(--destructive); }
  button, .btn {
    margin-top: 1rem; width: 100%; height: 2.5rem; border: 0; border-radius: var(--radius);
    background: var(--foreground); color: var(--background); font: inherit; font-weight: 500;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
    text-decoration: none;
  }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  button svg { width: 1rem; height: 1rem; }
  a.secondary { display: inline-block; margin-top: 1rem; color: var(--muted-foreground); font-size: 0.8125rem; }
`;

const triangleMark = `<svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 5 44 41H4Z" fill="var(--brand)"/>
    <path d="M24 17 35 37H13Z" fill="var(--background)" opacity="0.55"/>
  </svg>`;

const githubMark = `<svg viewBox="0 0 16 16" aria-hidden="true">
    <path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8"/>
  </svg>`;

function htmlClass(theme: ThemeChoice): string {
  if (theme === 'dark') return ' class="dark"';
  if (theme === 'light') return ' class="light"';
  return '';
}

function shell(title: string, body: string, theme: ThemeChoice, extraHead = ''): string {
  return `<!doctype html>
<html lang="en"${htmlClass(theme)}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
${extraHead}
</head>
<body>
${body}
</body>
</html>`;
}

export const HONEYPOT_FIELD = 'website';

export function renderLoginPage(options: {
  appName: string;
  next: string;
  message?: string;
  locked?: boolean;
  theme?: ThemeChoice;
}): string {
  const { appName, next, message, locked = false, theme = 'system' } = options;
  return shell(
    `Sign in · ${appName}`,
    `<main>
  ${triangleMark}
  <h1>${escapeHtml(appName)}</h1>
  <p>Owner sign-in only. Use the GitHub account that owns this app.</p>
  <form method="post" action="/auth/github">
    <input type="hidden" name="next" value="${escapeHtml(next)}">
    <div class="hp" aria-hidden="true">
      <label>Company website<input type="text" name="${HONEYPOT_FIELD}" tabindex="-1" autocomplete="off"></label>
    </div>
    <div class="message${message && !locked ? ' error' : ''}" role="status">${message ? escapeHtml(message) : ''}</div>
    <button type="submit"${locked ? ' disabled' : ''}>${githubMark}Sign in with GitHub</button>
  </form>
</main>`,
    theme
  );
}

export function renderGithubRedirectPage(options: {
  appName: string;
  authorizeUrl: string;
  theme?: ThemeChoice;
}): string {
  const url = escapeHtml(options.authorizeUrl);
  return shell(
    `Redirecting · ${options.appName}`,
    `<main>
  ${triangleMark}
  <h1>Continue in GitHub</h1>
  <p>Redirecting you to GitHub to sign in.</p>
  <a class="btn" href="${url}">Continue to GitHub</a>
</main>`,
    options.theme ?? 'system',
    `<meta http-equiv="refresh" content="0;url=${url}">`
  );
}

export function renderForbiddenPage(options: {
  appName: string;
  login: string;
  theme?: ThemeChoice;
}): string {
  const { appName, login, theme = 'system' } = options;
  return shell(
    `Access denied · ${appName}`,
    `<main>
  ${triangleMark}
  <h1>Access denied</h1>
  <p>This GitHub account isn't allowed to use ${escapeHtml(appName)}. No account was created.</p>
  <a class="secondary" href="${escapeHtml(login)}">Back to sign in</a>
</main>`,
    theme
  );
}
