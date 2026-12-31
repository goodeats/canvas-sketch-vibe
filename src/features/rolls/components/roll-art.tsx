import type { RollFeedItem } from '@shared/rolls/feed';
import { Copy, Ellipsis, ExternalLink, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ArtworkMetadata } from './justified-grid';
import { RejectItem } from './reject-item';
import { formatCreated, rollTransitionName } from './roll-time';
import { RollViewerButton } from './roll-viewer';

export function RollArt({
  roll,
  href,
  starred,
  pending,
  exportError,
  thumbnailSrc,
  onStar,
  onExport,
  onCopy,
  naturalRatio = false,
  onExpand
}: {
  roll: RollFeedItem;
  href: string;
  starred: boolean;
  pending: boolean;
  exportError?: string;
  thumbnailSrc?: string;
  onStar: (starred: boolean) => void;
  onExport: (kind: 'png' | 'svg') => void;
  onCopy?: () => void;
  naturalRatio?: boolean;
  onExpand?: (id: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const label = `${roll.recipe}, seed ${roll.seed}`;

  return (
    <article
      className="roll-vt flex h-full min-w-0 flex-col overflow-hidden rounded-md bg-card text-card-foreground"
      style={{ '--vt': rollTransitionName(roll.id) } as React.CSSProperties}
    >
      <Link
        to={href}
        viewTransition
        className="relative block w-full shrink-0 bg-mat focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        style={{ aspectRatio: naturalRatio ? roll.canvasWidth / roll.canvasHeight : 1 }}
        aria-label={label}
      >
        {failed ? (
          <p className="text-muted-foreground flex size-full items-center justify-center px-4 text-center text-[13px]">
            Preview unavailable for this roll.
          </p>
        ) : (
          <img
            src={thumbnailSrc ?? `/api/rolls/${roll.id}.png`}
            alt=""
            width={roll.canvasWidth}
            height={roll.canvasHeight}
            loading="lazy"
            className={cn(
              'roll-art-img absolute inset-0 size-full object-contain',
              loaded ? 'opacity-100' : 'opacity-0'
            )}
            style={{
              transitionProperty: 'opacity, transform',
              transitionDuration: 'var(--dur-image), var(--dur-fast)',
              transitionTimingFunction: 'var(--ease-out)'
            }}
            ref={(image) => {
              if (image?.complete && image.naturalWidth > 0) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        )}
      </Link>
      <ArtworkMetadata title={roll.recipe} date={<RollCreated iso={roll.createdAt} />}>
        <p className="font-mono text-xs tabular-nums">
          rev {roll.revision} · {roll.seed}
        </p>
      </ArtworkMetadata>
      <div className="flex flex-wrap items-center justify-end p-1">
        <Button
          type="button"
          variant="ghost"
          className="size-11"
          aria-pressed={starred}
          aria-label={starred ? `Unstar ${roll.recipe}` : `Star ${roll.recipe}`}
          disabled={pending}
          onClick={() => onStar(!starred)}
        >
          <Star className={starred ? 'fill-current' : undefined} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="size-11"
              aria-label={`Actions for ${roll.recipe}`}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <RejectItem roll={roll} />
            <DropdownMenuItem className="min-h-11" onSelect={() => onExport('png')}>
              Download PNG
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onSelect={() => onExport('svg')}>
              Download SVG
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onSelect={() => onCopy?.()}>
              <Copy />
              Copy id
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11">
              <Link to={`/lab?rollId=${encodeURIComponent(roll.id)}`}>
                <ExternalLink />
                Open in Lab
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {onExpand ? (
          <RollViewerButton roll={roll} onOpen={onExpand} className="md:inline-flex bg-transparent" />
        ) : null}
      </div>
      {exportError ? (
        <p className="text-destructive px-2 py-1 text-xs break-words" role="alert">
          {exportError}
        </p>
      ) : null}
    </article>
  );
}

export function RollCreated({ iso }: { iso: string }) {
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(true), []);
  return <time dateTime={iso}>{formatCreated(iso, local ? 'local' : 'UTC')}</time>;
}
