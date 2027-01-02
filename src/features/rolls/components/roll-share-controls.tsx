import { usePostHog } from '@posthog/react';
import { absoluteShareUrl, type ShareListItem, sharePath } from '@shared/rolls/shares';
import { ExternalLink, Link2, Link2Off } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ShareArt } from '@/features/export/share-art';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

/**
 * The one share control: create, copy, open, or unpublish a roll's unlisted link, or share its image.
 * Borderless and without a heading so the roll panel and the Shared dialog can each frame it.
 */
export function RollShareControls({
  rollId,
  origin,
  initialShare = null,
  onShareChange
}: {
  rollId: string;
  /** Site origin for the full link, such as `https://traingles.com`. */
  origin: string;
  initialShare?: ShareListItem | null;
  onShareChange?: (share: ShareListItem | null) => void;
}) {
  const posthog = usePostHog();
  const [share, setShare] = useState<ShareListItem | null>(initialShare);
  const [includeRecipe, setIncludeRecipe] = useState(initialShare?.includeRecipe ?? false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);
  const copyButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const checkboxId = `share-include-recipe-${rollId}`;

  // Creating and unpublishing replace the pressed button, so focus moves to the next step.
  useEffect(() => {
    if (pending || !moveFocus.current) return;
    moveFocus.current = false;
    (share ? copyButton : createButton).current?.focus();
  }, [pending, share]);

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
      if (!payload.share) throw new Error('The server did not return a share link.');
      moveFocus.current = !share;
      setShare(payload.share);
      onShareChange?.(payload.share);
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
      setStatus(publishError instanceof Error ? publishError.message : 'Could not create the share link.');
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
      await navigator.clipboard.writeText(absoluteShareUrl(share.slug, origin));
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
      moveFocus.current = true;
      setShare(null);
      onShareChange?.(null);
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

  const shareUrl = share ? absoluteShareUrl(share.slug, origin) : undefined;
  const shareImage = (
    <ShareArt
      src={`/api/rolls/${rollId}.png`}
      publicUrl={shareUrl}
      label="Share image…"
      variant={share ? 'outline' : 'ghost'}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-muted-foreground text-sm leading-6">
        {share
          ? 'Anyone with this link can view the roll without signing in. It is not listed anywhere.'
          : 'Create a link to this roll’s image. Anyone with the link can view it without signing in. It is not listed anywhere.'}
      </p>
      {share ? (
        <>
          <code className="bg-muted/60 block rounded-md px-2 py-1 font-mono text-xs break-all">
            {shareUrl}
          </code>
          <div className="flex flex-wrap gap-2">
            <Button
              ref={copyButton}
              type="button"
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
            {shareImage}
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
        <div className="flex flex-wrap gap-2">
          <Button
            ref={createButton}
            type="button"
            className="min-h-11"
            disabled={pending}
            onClick={() => void publish()}
          >
            <Link2 />
            Create share link
          </Button>
          {shareImage}
        </div>
      )}
      <p
        role="status"
        className={error ? 'text-destructive text-sm' : 'text-muted-foreground text-sm'}
        aria-live="polite"
      >
        {status}
      </p>
    </div>
  );
}
