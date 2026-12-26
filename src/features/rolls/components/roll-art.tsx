import type { RollFeedItem } from '@shared/rolls/feed';
import { Copy, Ellipsis, ExternalLink, Star } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { RejectItem } from './reject-item';
import { formatRelativeTime, rollTransitionName } from './roll-time';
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
  onExpand?: (id: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const label = `${roll.recipe}, seed ${roll.seed}`;

  return (
    <article
      className="roll-vt group relative size-full overflow-hidden rounded-[6px] bg-mat ring-1 ring-mat-ring ring-inset"
      style={{ '--vt': rollTransitionName(roll.id) } as React.CSSProperties}
    >
      <Link
        to={href}
        viewTransition
        className="absolute inset-0 z-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
              'roll-art-img size-full object-cover motion-safe:group-hover:scale-[1.015] motion-safe:group-focus-within:scale-[1.015]',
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-0.5 px-3 pt-12 pb-3 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
        style={{
          background: 'linear-gradient(to top, var(--scrim), transparent)',
          transitionDuration: 'var(--dur-fast)'
        }}
      >
        <p className="truncate text-[13px] font-medium text-scrim-foreground">{roll.recipe}</p>
        <p className="truncate font-mono text-[12px] text-scrim-muted tabular-nums">
          rev {roll.revision} · {roll.seed}
        </p>
        <p className="font-mono text-[12px] text-scrim-muted tabular-nums">
          {formatRelativeTime(roll.createdAt)}
        </p>
      </div>
      <div className="absolute top-1.5 right-1.5 z-20 flex items-center gap-0.5 sm:top-2 sm:right-2 sm:gap-1">
        <Button
          type="button"
          variant="secondary"
          className={cn(
            'size-9 bg-background/80 text-foreground sm:size-11',
            starred
              ? 'opacity-100'
              : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100'
          )}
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
              variant="secondary"
              className="size-9 bg-background/80 text-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 sm:size-11"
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
      </div>
      {onExpand ? (
        <RollViewerButton
          roll={roll}
          onOpen={onExpand}
          className="absolute bottom-1.5 right-1.5 z-20 bg-background/90"
        />
      ) : null}
      {exportError ? (
        <p
          className="text-destructive absolute inset-x-2 bottom-2 z-20 rounded-md bg-background/95 px-2 py-1 text-xs"
          role="alert"
        >
          {exportError}
        </p>
      ) : null}
    </article>
  );
}
