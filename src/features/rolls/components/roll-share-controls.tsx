import { usePostHog } from '@posthog/react';
import { type ShareListItem, sharePath } from '@shared/rolls/shares';
import { ExternalLink, Link2, Link2Off } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ShareArt } from '@/features/export/share-art';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

function absoluteShareUrl(slug: string): string {
  const path = sharePath(slug);
  return typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
}

/** Publish, copy, opt the recipe/seed in, or revoke one roll's unlisted link. */
export function RollShareControls({
  rollId,
  initialShare = null
}: {
  rollId: string;
  initialShare?: ShareListItem | null;
}) {
  const posthog = usePostHog();
  const [share, setShare] = useState<ShareListItem | null>(initialShare);
  const [includeRecipe, setIncludeRecipe] = useState(initialShare?.includeRecipe ?? false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);
  const checkboxId = `share-include-recipe-${rollId}`;

  async function publish(nextIncludeRecipe = includeRecipe) {
    const previousIncludeRecipe = share?.includeRecipe ?? false;
    setPending(true);
    setError(false);
    try {
      const response = await fetch(`/api/rolls/${rollId}/share`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ includeRecipe: nextIncludeRecipe })
      });
      if (!response.ok) throw new Error(await readError(response));
      const payload = (await response.json()) as { share?: ShareListItem };
      if (!payload.share) throw new Error('Publish did not return a share link.');
      setShare(payload.share);
      setIncludeRecipe(payload.share.includeRecipe);
      posthog.capture('roll_share_published', { include_recipe: payload.share.includeRecipe });
      setStatus(
        payload.share.includeRecipe
          ? 'Share link ready. The page now shows the seed and recipe JSON.'
          : 'Share link ready. The page shows the image only.'
      );
    } catch (publishError) {
      setIncludeRecipe(previousIncludeRecipe);
      setError(true);
      setStatus(publishError instanceof Error ? publishError.message : 'Could not publish that roll.');
    } finally {
      setPending(false);
    }
  }

  function onIncludeRecipe(checked: boolean) {
    setIncludeRecipe(checked);
    if (share) void publish(checked);
  }

  async function copy() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(absoluteShareUrl(share.slug));
      posthog.capture('roll_share_link_copied', { include_recipe: share.includeRecipe });
      setError(false);
      setStatus('Copied the share link.');
    } catch {
      setError(true);
      setStatus('Could not copy the link.');
    }
  }

  async function revoke() {
    if (!window.confirm('Unpublish this roll? The existing link will stop working.')) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch(`/api/rolls/${rollId}/share`, {
        method: 'DELETE',
        headers: { accept: 'application/json' }
      });
      if (!response.ok) throw new Error(await readError(response));
      setShare(null);
      setIncludeRecipe(false);
      posthog.capture('roll_share_revoked');
      setStatus('Unpublished. The old link now returns 404.');
    } catch (revokeError) {
      setError(true);
      setStatus(revokeError instanceof Error ? revokeError.message : 'Could not unpublish that roll.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4" aria-label="Share">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">Share</h2>
        <ShareArt
          src={`/api/rolls/${rollId}.png`}
          publicUrl={share ? absoluteShareUrl(share.slug) : undefined}
        />
        <p className="text-muted-foreground text-sm leading-6">
          An unlisted link to the stored PNG. Anyone with it can view the roll without signing in.
        </p>
      </div>
      {share ? (
        <>
          <code className="bg-muted/60 block rounded-md px-2 py-1 font-mono text-xs break-all">
            {sharePath(share.slug)}
          </code>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={pending}
              onClick={() => void copy()}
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
          </div>
        </>
      ) : null}
      <label htmlFor={checkboxId} className="flex min-h-11 items-center gap-2 text-sm">
        <input
          id={checkboxId}
          type="checkbox"
          checked={includeRecipe}
          disabled={pending}
          className="size-4 accent-[var(--brand)]"
          onChange={(event) => onIncludeRecipe(event.target.checked)}
        />
        Include seed and recipe JSON
      </label>
      {share ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 self-start"
          disabled={pending}
          onClick={() => void revoke()}
        >
          <Link2Off />
          Unpublish
        </Button>
      ) : (
        <Button
          type="button"
          className="min-h-11 self-start"
          disabled={pending}
          onClick={() => void publish()}
        >
          <Link2 />
          Publish share link
        </Button>
      )}
      <p
        role="status"
        className={error ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'}
        aria-live="polite"
      >
        {status}
      </p>
    </section>
  );
}
