import type { RollFeedItem } from '@shared/rolls/feed';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function RollCard({
  roll,
  href,
  starred,
  pending,
  exportError,
  thumbnailSrc,
  onStar,
  onExport
}: {
  roll: RollFeedItem;
  href: string;
  starred: boolean;
  pending: boolean;
  exportError?: string;
  thumbnailSrc?: string;
  onStar: (starred: boolean) => void;
  onExport: (kind: 'png' | 'svg', width: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [width, setWidth] = useState('');
  const label = `${roll.recipe}, seed ${roll.seed}`;

  return (
    <article className="bg-card flex min-w-0 flex-col overflow-hidden rounded-xl border">
      <Link to={href} className="bg-muted block min-w-0">
        {failed ? (
          <p
            className="text-muted-foreground flex items-center justify-center px-4 text-center text-sm"
            style={{ aspectRatio: `${roll.canvasWidth} / ${roll.canvasHeight}` }}
          >
            Preview unavailable for this roll.
          </p>
        ) : (
          <img
            src={thumbnailSrc ?? `/api/rolls/${roll.id}.png`}
            alt={label}
            loading="lazy"
            className="w-full object-contain"
            style={{ aspectRatio: `${roll.canvasWidth} / ${roll.canvasHeight}` }}
            onError={() => setFailed(true)}
          />
        )}
      </Link>
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-medium">
              <Link to={href}>{roll.recipe}</Link>
            </h2>
            <p className="text-muted-foreground truncate text-xs">
              rev {roll.revision} · {roll.seed} · engine {roll.engineVersion}
            </p>
            <p className="text-muted-foreground text-xs">{formatWhen(roll.createdAt)}</p>
          </div>
          <Button
            type="button"
            variant={starred ? 'secondary' : 'outline'}
            className="size-11 shrink-0"
            aria-pressed={starred}
            aria-label={starred ? `Unstar ${roll.recipe}` : `Star ${roll.recipe}`}
            disabled={pending}
            onClick={() => onStar(!starred)}
          >
            <Star className={starred ? 'fill-current' : undefined} />
          </Button>
        </div>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const kind = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
            if (kind === 'png' || kind === 'svg') onExport(kind, width);
          }}
        >
          <label
            htmlFor={`width-${roll.id}`}
            className="text-muted-foreground flex items-center gap-2 text-xs"
          >
            Width
            <Input
              id={`width-${roll.id}`}
              name="width"
              inputMode="numeric"
              value={width}
              placeholder="Original"
              className="h-11 w-28"
              onChange={(event) => setWidth(event.target.value)}
            />
          </label>
          <Button type="submit" value="png" variant="outline" className="min-h-11">
            PNG
          </Button>
          <Button type="submit" value="svg" variant="outline" className="min-h-11">
            SVG
          </Button>
        </form>
        {exportError ? <p className="text-destructive text-xs">{exportError}</p> : null}
      </div>
    </article>
  );
}
