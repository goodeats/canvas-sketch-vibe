const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character
  );

export const pinLoginPageHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer'
};

export function renderPinLoginPage(options: {
  appName: string;
  next: string;
  pinLength: number;
  message?: string;
  locked?: boolean;
}): string {
  const { appName, next, pinLength, message, locked = false } = options;
  const cells = Array.from({ length: pinLength }, () => '<span class="cell"></span>').join('');

  return `<!doctype html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Unlock · ${escapeHtml(appName)}</title>
<style>
  :root {
    color-scheme: dark;
    --background: oklch(0.145 0 0);
    --card: oklch(0.205 0 0);
    --foreground: oklch(0.985 0 0);
    --muted: oklch(0.708 0 0);
    --border: oklch(1 0 0 / 10%);
    --ring: oklch(0.556 0 0);
    --danger: oklch(0.704 0.191 22.216);
    --radius: 0.625rem;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 1.5rem;
    background:
      radial-gradient(60rem 40rem at 50% -10%, oklch(0.3 0.08 270 / 35%), transparent 70%),
      var(--background);
    color: var(--foreground);
    font: 15px/1.5 "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  main {
    width: min(22rem, 100%); padding: 2rem 1.75rem; text-align: center;
    background: var(--card); border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.8);
    box-shadow: 0 24px 64px -24px oklch(0 0 0 / 60%);
  }
  .mark { width: 2.75rem; height: 2.75rem; margin: 0 auto 1rem; }
  h1 { margin: 0; font-size: 1.125rem; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0.25rem 0 0; color: var(--muted); font-size: 0.875rem; }
  form { margin-top: 1.5rem; }
  .field { position: relative; display: flex; justify-content: center; gap: 0.625rem; }
  .cell {
    width: 3rem; height: 3.5rem; border-radius: var(--radius); border: 1px solid var(--border);
    background: oklch(1 0 0 / 4%); display: grid; place-items: center; transition: border-color .15s, box-shadow .15s;
  }
  .cell.filled::after { content: ""; width: 0.75rem; height: 0.75rem; border-radius: 50%; background: var(--foreground); }
  .cell.active { border-color: var(--ring); box-shadow: 0 0 0 3px oklch(0.556 0 0 / 35%); }
  .field.error .cell { border-color: var(--danger); }
  .field.shake { animation: shake .35s; }
  @keyframes shake { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
  #pin {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0;
    font-size: 16px; caret-color: transparent; cursor: pointer;
  }
  #pin:disabled { cursor: not-allowed; }
  .message { min-height: 1.25rem; margin-top: 1rem; font-size: 0.8125rem; color: var(--muted); }
  .message.error { color: var(--danger); }
  button {
    margin-top: 1rem; width: 100%; height: 2.5rem; border: 0; border-radius: var(--radius);
    background: var(--foreground); color: var(--background); font: inherit; font-weight: 500; cursor: pointer;
  }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
<noscript><style>#pin { position: static; opacity: 1; height: 3rem; text-align: center; letter-spacing: 0.5em; } .cell { display: none; }</style></noscript>
</head>
<body>
<main>
  <svg class="mark" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 5 44 41H4Z" fill="oklch(0.72 0.17 150)"/>
    <path d="M24 17 35 37H13Z" fill="oklch(0.145 0 0)" opacity="0.55"/>
  </svg>
  <h1>${escapeHtml(appName)}</h1>
  <p>Enter your ${pinLength}-digit PIN</p>
  <form method="post" action="/login" id="form">
    <input type="hidden" name="next" value="${escapeHtml(next)}">
    <input type="text" name="username" value="owner" autocomplete="username" hidden>
    <label class="sr-only" for="pin">PIN</label>
    <div class="field${message && !locked ? ' error' : ''}" id="field">
      ${cells}
      <input id="pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password"
        pattern="[0-9]{${pinLength}}" maxlength="${pinLength}" required autofocus${locked ? ' disabled' : ''}>
    </div>
    <div class="message${message && !locked ? ' error' : ''}" role="status">${message ? escapeHtml(message) : ''}</div>
    <button type="submit"${locked ? ' disabled' : ''}>Unlock</button>
  </form>
</main>
<script>
  const input = document.getElementById('pin');
  const field = document.getElementById('field');
  const form = document.getElementById('form');
  const cells = [...field.querySelectorAll('.cell')];
  const paint = () => {
    const length = input.value.length;
    const focused = document.activeElement === input;
    cells.forEach((cell, index) => {
      cell.classList.toggle('filled', index < length);
      cell.classList.toggle('active', focused && index === Math.min(length, cells.length - 1));
    });
  };
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\\D/g, '').slice(0, cells.length);
    field.classList.remove('error');
    paint();
    if (input.value.length === cells.length) form.requestSubmit();
  });
  input.addEventListener('focus', paint);
  input.addEventListener('blur', paint);
  form.addEventListener('submit', () => { input.readOnly = true; });
  if (field.classList.contains('error')) field.classList.add('shake');
  paint();
</script>
</body>
</html>`;
}
