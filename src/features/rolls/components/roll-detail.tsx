import { type RollFeedItem, rollDownloadName } from '@shared/rolls/feed';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

async function readError(response: Response): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { message?: unknown } | null;
  return typeof payload?.message === 'string' ? payload.message : 'Request failed.';
}

export function RollDetail({ roll, backHref }: { roll: RollFeedItem; backHref: string }) {
  const [starred, setStarred] = useState(roll.starred);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState('');
  const [width, setWidth] = useState('');
  const [exportError, setExportError] = useState('');
  const [failed, setFailed] = useState(false);

  async function onStar() {
    const previous = starred;
    const next = !starred;
    setPending(true);
    setStarred(next);
    try {
      const response = await fetch(`/api/rolls/${roll.id}/star`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ starred: next })
      });
      if (!response.ok) throw new Error(await readError(response));
      setStatus(next ? `Starred ${roll.recipe}.` : `Removed the star from ${roll.recipe}.`);
    } catch (error) {
      setStarred(previous);
      setStatus(error instanceof Error ? error.message : 'Could not update the star.');
    } finally {
      setPending(false);
    }
  }

  async function onExport(kind: 'png' | 'svg') {
    setExportError('');
    const params = width.trim() ? `?width=${encodeURIComponent(width.trim())}` : '';
    const response = await fetch(`/api/rolls/${roll.id}.${kind}${params}`);
    if (!response.ok) {
      setExportError(await readError(response));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = rollDownloadName(roll.recipe, roll.seed, kind);
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <Link to={backHref} className="min-h-11 underline">
        Back to Rolls
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{roll.recipe}</h1>
          <p className="text-muted-foreground text-sm">
            Revision {roll.revision} · seed {roll.seed}
          </p>
        </div>
        <Button
          type="button"
          variant={starred ? 'secondary' : 'outline'}
          className="min-h-11"
          aria-pressed={starred}
          aria-label={starred ? `Unstar ${roll.recipe}` : `Star ${roll.recipe}`}
          disabled={pending}
          onClick={() => void onStar()}
        >
          <Star className={starred ? 'fill-current' : undefined} />
          {starred ? 'Starred' : 'Star'}
        </Button>
      </div>
      <p role="status" className="sr-only">
        {status}
      </p>
      {failed ? (
        <p className="text-muted-foreground rounded-xl border px-4 py-16 text-center">
          Preview unavailable for this roll.
        </p>
      ) : (
        <img
          src={`/api/rolls/${roll.id}.png`}
          alt={`${roll.recipe}, seed ${roll.seed}`}
          className="w-full rounded-xl border object-contain"
          style={{ aspectRatio: `${roll.canvasWidth} / ${roll.canvasHeight}` }}
          onError={() => setFailed(true)}
        />
      )}
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Engine</dt>
          <dd>{roll.engineVersion}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Created</dt>
          <dd>{roll.createdAt}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Triangles</dt>
          <dd>{roll.itemCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Stored PNG</dt>
          <dd>{roll.pngWidth}px wide</dd>
        </div>
      </dl>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const kind = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
          if (kind === 'png' || kind === 'svg') void onExport(kind);
        }}
      >
        <label htmlFor="export-width" className="flex flex-col gap-1 text-sm">
          Export width
          <Input
            id="export-width"
            value={width}
            inputMode="numeric"
            placeholder="Original"
            className="h-11 w-32"
            onChange={(event) => setWidth(event.target.value)}
          />
        </label>
        <Button type="submit" value="png" className="min-h-11">
          Download PNG
        </Button>
        <Button type="submit" value="svg" variant="outline" className="min-h-11">
          Download SVG
        </Button>
      </form>
      {exportError ? (
        <p className="text-destructive text-sm" role="alert">
          {exportError} The original PNG is still available with no width.
        </p>
      ) : null}
    </div>
  );
}
