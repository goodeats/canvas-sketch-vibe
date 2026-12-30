import { useEffect, useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { type Grant, permissions } from '../../shared/mcp-grants';
export function AccessControls({ url, enabled }: { url: string; enabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [grant, setGrant] = useState<{ token: string; expiresAt: number }>();
  const [tokens, setTokens] = useState<Grant[]>();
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
      setOpen(false);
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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 text-sm sm:p-8">
      <h1 className="text-xl font-semibold">MCP access</h1>
      <section className="grid gap-3">
        <Heading
          title="Connect a client"
          description="Claude, Cursor, and ChatGPT connect with OAuth. No personal token is needed."
        />
        <Card variant="sunken" size="sm">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <code className="break-all">{url}</code>
            <Button size="comfortable" variant="outline" onClick={() => copy(url, 'URL')}>
              Copy URL
            </Button>
          </CardContent>
        </Card>
      </section>
      {!open && message && <p role="status">{message}</p>}
      {enabled ? (
        <>
          <Separator />
          <ConnectedApps />
          <Separator />
          <section className="grid gap-3">
            <Heading
              title="Personal tokens"
              description="Use a separate token for each trusted client that requires one."
            />
            {tokens?.length === 0 && <p className="text-muted-foreground">No active tokens.</p>}
            {tokens?.map((t) => (
              <AccessRow
                key={t.id}
                name={t.name}
                scopes={t.scopes}
                lastUsed={t.lastUsed}
                expiresAt={t.expiresAt}
                busy={busy}
                onConfirm={() => manage('revoke', { id: t.id })}
              />
            ))}
            <Dialog
              open={open}
              onOpenChange={(next) => {
                if (busy) return;
                setOpen(next);
                setGrant(undefined);
                show(false);
                report('');
                setDuration('2160');
              }}
            >
              <DialogTrigger asChild>
                <Button size="comfortable" className="sm:justify-self-start">
                  Create token
                </Button>
              </DialogTrigger>
              <DialogContent showCloseButton={false} className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>{grant ? 'Personal token' : 'Create token'}</DialogTitle>
                  <DialogDescription>
                    {grant
                      ? 'Copy this token before closing. Never paste it into chat.'
                      : 'Choose only the permissions this client needs.'}
                  </DialogDescription>
                </DialogHeader>
                {!grant && (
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
                      <Input
                        className="min-h-11"
                        id="grant-name"
                        required
                        maxLength={60}
                        name="name"
                        placeholder="Triangle Art"
                      />
                    </label>
                    <label className="grid gap-1 font-medium">
                      Expires
                      <select
                        className="min-h-11 rounded-lg border bg-background p-2"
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
                        <Input
                          className="min-h-11"
                          id="grant-date"
                          name="date"
                          type="datetime-local"
                          required
                        />
                      </label>
                    )}
                    <fieldset className="grid gap-2">
                      <legend className="mb-2 font-medium">Permissions</legend>
                      {Object.entries(permissions).map(([key, description]) => (
                        <label key={key} className="flex min-h-11 items-start gap-3">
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
                    <Button size="comfortable" disabled={busy} type="submit">
                      Generate token
                    </Button>
                  </form>
                )}
                <p role="status">{message}</p>
                {grant && (
                  <>
                    <p>Expires {new Date(grant.expiresAt).toLocaleString()}</p>
                    <code className="ph-no-capture ph-mask break-all" data-sentry-block="true">
                      {shown ? grant.token : '••••••••••••'}
                    </code>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="comfortable"
                        variant="outline"
                        aria-pressed={shown}
                        onClick={() => show(!shown)}
                      >
                        {shown ? 'Hide' : 'Show'}
                      </Button>
                      <Button size="comfortable" onClick={() => copy(grant.token, 'Token')}>
                        Copy token
                      </Button>
                    </div>
                  </>
                )}

                <DialogClose asChild>
                  <Button size="comfortable" variant="outline" disabled={busy}>
                    {grant ? 'Done' : 'Cancel'}
                  </Button>
                </DialogClose>
              </DialogContent>
            </Dialog>
          </section>
        </>
      ) : (
        <p>MCP is disabled in this environment.</p>
      )}
    </div>
  );
}

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <header className="grid gap-1">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-muted-foreground">{description}</p>
    </header>
  );
}

function AccessRow({
  name,
  scopes,
  lastUsed,
  expiresAt,
  busy,
  onConfirm
}: {
  name: string;
  scopes: readonly string[];
  lastUsed?: number | null;
  expiresAt?: number;
  busy: boolean;
  onConfirm: () => void;
}) {
  const action = expiresAt ? 'Revoke' : 'Disconnect';
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid min-w-0 gap-2">
          <strong className="break-all">{name}</strong>
          <div className="flex flex-wrap gap-1">
            {scopes.map((scope) => (
              <Badge key={scope} variant="muted">
                {scope}
              </Badge>
            ))}
          </div>
          <div className="text-xs leading-5 text-muted-foreground">
            {expiresAt && <p>Expires {new Date(expiresAt).toLocaleString()}</p>}
            <p>Last used {lastUsed ? new Date(lastUsed).toLocaleString() : '—'}</p>
          </div>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="comfortable" variant="outline" disabled={busy} aria-label={action + ' ' + name}>
              {action}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="break-all">
                {action} {name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {expiresAt
                  ? 'Clients using this token will lose access immediately.'
                  : 'This app will lose access until you connect it again.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="comfortable">Cancel</AlertDialogCancel>
              <AlertDialogAction size="comfortable" variant="destructive" onClick={onConfirm}>
                {action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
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
    <section className="grid gap-3">
      <Heading
        title="Connected apps"
        description="Review the apps you’ve authorized through OAuth and their permissions."
      />
      {error && <p role="alert">{error}</p>}
      {apps?.length === 0 && <p role="status">No connected apps.</p>}
      {apps?.map((app) => (
        <AccessRow
          key={app.id}
          name={app.name}
          scopes={[...new Set(app.scopes.split(/[ ,]+/).filter(Boolean))]}
          lastUsed={app.lastUsed}
          busy={busy}
          onConfirm={() => disconnect(app.id)}
        />
      ))}
    </section>
  );
}
