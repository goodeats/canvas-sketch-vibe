import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
export function AccessControls({ url, enabled }: { url: string; enabled: boolean }) {
  const [grant, setGrant] = useState<{ token: string; expiresAt: number }>();
  const [shown, show] = useState(false);
  const [message, report] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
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
    const timer = setTimeout(expire, Math.max(0, grant.expiresAt - Date.now()));
    document.addEventListener('visibilitychange', expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [grant]);
  async function manage(action: 'generate' | 'revoke') {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    show(false);
    setGrant(undefined);
    report('');
    try {
      const response = await fetch(`/api/mcp-token/${action}`, {
        method: 'POST',
        mode: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal
      });
      if (!response.ok) throw new Error();
      const result = action === 'generate' ? await response.json() : undefined;
      if (!controller.signal.aborted) {
        setGrant(result);
        report(result ? 'Token generated.' : 'Temporary access revoked.');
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
      <p>
        Connect a trusted client to Triangle Art. Anyone with this token can use every MCP tool, including
        reading your library and saving or changing art. Never paste it into chat.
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
          <p>
            Generating a token replaces the previous temporary token. It lasts one hour. Leaving this page
            clears the displayed value. You can return to revoke access.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => manage('generate')}>
              Generate token
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => manage('revoke')}>
              Revoke
            </Button>
          </div>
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
        </>
      ) : (
        <p>MCP is disabled in this environment.</p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
