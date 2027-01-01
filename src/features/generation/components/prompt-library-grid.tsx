import type { PromptLibraryItem } from '@shared/generation';
import { promptLibraryAssetUrl } from '@shared/generation';
import { StarIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface PromptLibraryGridProps {
  items: PromptLibraryItem[];
  selectedPromptId?: string;
}

export function PromptLibraryGrid({ items, selectedPromptId }: PromptLibraryGridProps) {
  if (items.length === 0) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/10">
        <CardContent className="flex min-h-[320px] items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          Generated images appear here after you run a prompt from the panel on the right.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 overflow-y-auto p-1">
      {items.map((item) => {
        const isActive = item.id === selectedPromptId;

        return (
          <Link
            key={item.id}
            aria-current={isActive ? 'page' : undefined}
            to={`/prompts/${item.id}`}
            className={cn(
              'group relative overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/40',
              isActive && 'border-primary ring-2 ring-primary/30'
            )}
          >
            <img
              src={promptLibraryAssetUrl(item.filename)}
              alt={item.prompt}
              className="aspect-square w-full object-cover"
            />
            <div className="space-y-1 border-t border-border/60 bg-card/95 p-2">
              <div className="flex items-center gap-1">
                <p className="truncate text-xs font-medium">{item.name}</p>
                {item.starred ? <StarIcon className="size-3 shrink-0 fill-amber-400 text-amber-400" /> : null}
              </div>
              <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{item.prompt}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

interface PromptLibraryPreviewProps {
  item: PromptLibraryItem | null;
}

export function PromptLibraryPreview({ item }: PromptLibraryPreviewProps) {
  if (!item) {
    return (
      <Card className="flex min-h-0 flex-1 flex-col border-border/70 bg-muted/10">
        <CardContent className="flex flex-1 items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
          Select a prompt from the grid or sidebar to preview it here.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card size="sm" className="flex min-h-0 flex-1 flex-col overflow-hidden border-border/70">
      <CardContent className="flex min-h-0 flex-1 flex-col gap-panel">
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border bg-muted/20">
          <img
            src={promptLibraryAssetUrl(item.filename)}
            alt={item.prompt}
            className="max-h-full max-w-full object-contain"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">{item.name}</p>
          <p className="text-xs text-muted-foreground">
            {item.width} × {item.height}px · {item.modelId}
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground">{item.prompt}</p>
        </div>
      </CardContent>
    </Card>
  );
}
