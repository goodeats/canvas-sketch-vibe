import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type Grant, permissions } from '../../shared/mcp-grants';
export function AccessControls({ url, enabled }: { url: string; enabled: boolean }) {
  const [grant, setGrant] = useState<{ token: string; expiresAt: number }>();
  const [tokens, setTokens] = useState<Grant[]>([]);
  const [duration, setDuration] = useState('2160');
  const [shown, show] = useState(false);
  const [message, report] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetch('/api/mcp-token/list', {
      method: 'POST',
      mode: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setTokens(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) report('Could not load tokens. Reload to try again.');
      });
    pending.current = controller;
    return () => controller.abort();
  }, [enabled]);
  useEffect(() => {
    function clear() {
      pending.current?.abort();
      setGrant(undefined);
      show(false);
      setBusy(false);
      report('');
    }
    window.addEventListener('pagehide', clear);
    return () => {
      pending.current?.abort();
      window.removeEventListener('pagehide', clear);
    };
  }, []);
  useEffect(() => {
    if (!grant) return;
    function expire() {
      if (grant && Date.now() >= grant.expiresAt) {
        setGrant(undefined);
        show(false);
        report('Token expired.');
      }
    }
    const timer = setInterval(expire, 30000);
    document.addEventListener('visibilitychange', expire);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [grant]);
  async function manage(action: 'generate' | 'revoke', payload: object) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    show(false);
    setGrant(undefined);
    report('');
    try {
      const response = await fetch(`/api/mcp-token/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        mode: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) {
        setTokens(result.tokens);
        setGrant(result.grant);
        report(
          result.grant
            ? 'Token generated. Copy it now. It cannot be shown again after you leave.'
            : 'Access revoked.'
        );
      }
    } catch {
      if (!controller.signal.aborted) report('Could not confirm the change. Sign in and try again.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      report(`${label} copied.`);
    } catch {
      report('Clipboard unavailable. Check browser permissions.');
    }
  }
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 p-5 text-sm leading-6">
      <h1 className="text-xl font-semibold">MCP access</h1>
      {enabled && <ConnectedApps />}
      <h2 className="font-semibold">Personal tokens</h2>
      <p>
        Create a separate personal token for each trusted client. Choose only the permissions it needs. Never
        paste a token into chat.
      </p>
      <div className="break-all">
        <strong>Environment</strong> {new URL(url).hostname}
        <br />
        <code>{url}</code>
      </div>
      <Button variant="outline" onClick={() => copy(url, 'URL')}>
        Copy URL
      </Button>
      {enabled ? (
        <>
          <form
            className="grid w-full gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const expiresAt =
                duration === 'custom'
                  ? Date.parse(String(form.get('date')))
                  : Date.now() + Number(duration) * 3600000;
              if (
                !Number.isFinite(expiresAt) ||
                expiresAt <= Date.now() ||
                expiresAt > Date.now() + 365 * 86400000
              ) {
                report('Choose a future expiry within one year.');
                return;
              }
              void manage('generate', {
                name: form.get('name'),
                scopes: ['read', ...form.getAll('scope')],
                expiresAt
              });
            }}
          >
            <label htmlFor="grant-name" className="grid gap-1 font-medium">
              Token name
              <Input id="grant-name" required maxLength={60} name="name" placeholder="Triangle Art" />
            </label>
            <label className="grid gap-1 font-medium">
              Expires
              <select
                className="rounded-lg border bg-background p-2"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              >
                <option value="1">1 hour</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
                <option value="2160">90 days</option>
                <option value="custom">Custom date (up to one year)</option>
              </select>
            </label>
            {duration === 'custom' && (
              <label htmlFor="grant-date">
                Local expiry date and time
                <Input id="grant-date" name="date" type="datetime-local" required />
              </label>
            )}
            <fieldset className="grid gap-2">
              <legend className="mb-2 font-medium">Permissions</legend>
              {Object.entries(permissions).map(([key, description]) => (
                <label key={key} className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    name="scope"
                    value={key}
                    defaultChecked={key === 'read'}
                    disabled={key === 'read'}
                    className="mt-1 size-4 shrink-0"
                  />
                  <span>
                    <strong className="capitalize">{key}</strong> {description}
                  </span>
                </label>
              ))}
            </fieldset>
            <Button disabled={busy} type="submit">
              Generate token
            </Button>
          </form>
          <p role="status">{message}</p>
          {grant && (
            <>
              <p>Expires {new Date(grant.expiresAt).toLocaleString()}</p>
              <code className="ph-no-capture ph-mask break-all" data-sentry-block="true">
                {shown ? grant.token : '••••••••••••'}
              </code>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" aria-pressed={shown} onClick={() => show(!shown)}>
                  {shown ? 'Hide' : 'Show'}
                </Button>
                <Button onClick={() => copy(grant.token, 'Token')}>Copy token</Button>
              </div>
            </>
          )}
          <section className="grid w-full gap-2">
            <h2 className="font-semibold">Active tokens</h2>
            {tokens.map((t) => (
              <div key={t.id} className="grid gap-1 rounded-lg border p-3">
                <strong className="break-all">{t.name}</strong>
                <span>{t.scopes.join(' · ')}</span>
                <span>Expires {new Date(t.expiresAt).toLocaleString()}</span>
                <span>Last used {t.lastUsed ? new Date(t.lastUsed).toLocaleString() : '—'}</span>
                <Button variant="outline" disabled={busy} onClick={() => manage('revoke', { id: t.id })}>
                  Revoke {t.name}
                </Button>
              </div>
            ))}
          </section>
        </>
      ) : (
        <p>MCP is disabled in this environment.</p>
      )}
    </section>
  );
}

type ConnectedApp = { id: string; name: string; lastUsed: number | null; scopes: string };

async function connections(signal?: AbortSignal, id?: string): Promise<ConnectedApp[]> {
  const response = await fetch(id ? '/api/mcp-token/disconnect' : '/api/mcp-token/apps', {
    method: 'POST',
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id })
  });
  if (!response.ok) throw Error();
  return response.json();
}

function ConnectedApps() {
  const [apps, setApps] = useState<ConnectedApp[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void connections(controller.signal)
      .then(setApps)
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load connected apps. Reload to try again.');
      });
    return () => controller.abort();
  }, []);
  async function disconnect(id: string) {
    setBusy(true);
    setError('');
    try {
      setApps(await connections(undefined, id));
    } catch {
      setError('Could not confirm disconnection. Reload to check access.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid w-full gap-2">
      <h2 className="font-semibold">Connected apps</h2>
      {error && <p role="alert">{error}</p>}
      {apps?.length === 0 && <p role="status">No connected apps.</p>}
      {apps?.map((app) => (
        <div key={app.id} className="grid min-w-0 gap-1 rounded-lg border p-3">
          <strong className="break-all">{app.name}</strong>
          <span className="break-all text-xs text-muted-foreground">{app.id}</span>
          <span>{[...new Set(app.scopes.split(/[ ,]/))].join(' · ')}</span>
          <span>Last used {app.lastUsed ? new Date(app.lastUsed).toLocaleString() : '—'}</span>
          <Button
            variant="outline"
            disabled={busy}
            aria-label={'Disconnect ' + app.name}
            onClick={() => disconnect(app.id)}
          >
            Disconnect
          </Button>
        </div>
      ))}
    </section>
  );
}
