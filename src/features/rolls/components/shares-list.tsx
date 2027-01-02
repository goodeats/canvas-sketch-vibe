import { absoluteShareUrl, type ShareListItem, sharePath } from '@shared/rolls/shares';
import { ExternalLink, Link2, Link2Off } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { type ShareableRoll, useNewShareLinkDialog } from './new-share-link-dialog';
import { formatCreated } from './roll-time';
import { RollViewer, RollViewerButton } from './roll-viewer';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

export function SharesList({
  initialShares,
  rolls,
  origin
}: {
  initialShares: ShareListItem[];
  rolls: ShareableRoll[];
  origin: string;
}) {
  const [shares, setShares] = useState(initialShares);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState('');
  const [viewing, setViewing] = useState<string | null>(null);
  const create = useNewShareLinkDialog({
    rolls,
    shares,
    origin,
    onShareChange: (rollId, share) =>
      setShares((current) => {
        if (!share) return current.filter((item) => item.rollId !== rollId);
        return current.some((item) => item.rollId === rollId)
          ? current.map((item) => (item.rollId === rollId ? share : item))
          : [share, ...current];
      })
  });

  async function copy(share: ShareListItem) {
    try {
      await navigator.clipboard.writeText(absoluteShareUrl(share.slug, origin));
      setStatus(`Copied the share link for ${share.recipe}.`);
    } catch {
      setStatus('Could not copy the link.');
    }
  }

  async function revoke(share: ShareListItem) {
    if (!window.confirm(`Unpublish ${share.recipe}? The existing link will stop working.`)) return;
    setPending((current) => ({ ...current, [share.rollId]: true }));
    try {
      const response = await fetch(`/api/rolls/${share.rollId}/share`, {
        method: 'DELETE',
        headers: { accept: 'application/json' }
      });
      if (!response.ok) throw new Error(await readError(response));
      setShares((current) => current.filter((item) => item.rollId !== share.rollId));
      setStatus(`Unpublished ${share.recipe}. The old link now returns 404.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not unpublish that roll.');
    } finally {
      setPending((current) => ({ ...current, [share.rollId]: false }));
    }
  }

  return (
    <main className="flex min-w-0 flex-col gap-4 p-4 pb-6 md:p-6">
      <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Shared</h1>
          <p className="text-muted-foreground max-w-2xl text-sm leading-6">
            Unlisted links to rolls. Anyone with a link can open it without signing in. Sharing never changes
            the roll; unpublishing makes the old link return 404.
          </p>
        </div>
        {rolls.length > 0 ? <div className="shrink-0">{create.headerButton}</div> : null}
      </header>
      {create.dialog}
      <RollViewer
        rolls={shares.map((share) => ({
          ...share,
          id: share.rollId,
          publicUrl: absoluteShareUrl(share.slug, origin)
        }))}
        openId={viewing}
        onOpenChange={setViewing}
      />
      <p role="status" className={status ? 'text-muted-foreground text-sm' : 'sr-only'}>
        {status}
      </p>
      {shares.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">Nothing shared yet</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            {rolls.length > 0 ? (
              'Choose a roll and create a link you can send to anyone.'
            ) : (
              <>
                There are no rolls to share yet. Make one in{' '}
                <Link to="/lab" className="underline underline-offset-4">
                  Lab
                </Link>
                .
              </>
            )}
          </p>
          {rolls.length > 0 ? <div className="mt-3">{create.emptyButton}</div> : null}
        </div>
      ) : (
        <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
          {shares.map((share) => (
            <li key={share.slug} className="min-w-0">
              <article className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-3 ring-1 ring-foreground/10">
                <div className="flex min-w-0 gap-3">
                  <img
                    src={`/api/rolls/${share.rollId}.png`}
                    alt={`${share.recipe}, seed ${share.seed}`}
                    className="bg-muted h-20 w-20 shrink-0 rounded-sm object-cover"
                    loading="lazy"
                  />
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="truncate text-base font-medium">{share.recipe}</h2>
                    <p className="text-muted-foreground truncate font-mono text-xs tabular-nums">
                      rev {share.revision} · seed {share.seed}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {share.includeRecipe ? 'Image, seed, and recipe' : 'Image only'} · shared{' '}
                      {formatCreated(share.updatedAt)}
                    </p>
                  </div>
                </div>
                <code className="bg-muted/60 block rounded-md px-2 py-1 font-mono text-xs break-all">
                  {absoluteShareUrl(share.slug, origin)}
                </code>
                <div className="flex flex-wrap gap-2">
                  <RollViewerButton roll={{ ...share, id: share.rollId }} onOpen={setViewing} />
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => void copy(share)}
                  >
                    <Link2 />
                    Copy link
                  </Button>
                  <Button asChild variant="outline" className="min-h-11">
                    <a href={sharePath(share.slug)} target="_blank" rel="noreferrer">
                      <ExternalLink />
                      Open
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={pending[share.rollId] ?? false}
                    onClick={() => void revoke(share)}
                  >
                    <Link2Off />
                    Unpublish
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground text-xs">
        {shares.length} {shares.length === 1 ? 'link' : 'links'}, newest first.
      </p>
    </main>
  );
}
