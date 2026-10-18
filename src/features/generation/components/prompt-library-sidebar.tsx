import type { PromptLibraryItem } from '@shared/generation';
import { promptLibraryAssetUrl } from '@shared/generation';
import { PencilIcon, StarIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { RenamePromptDialog } from './rename-prompt-dialog';

interface PromptLibrarySidebarItemProps {
  item: PromptLibraryItem;
  isActive: boolean;
  onToggleStar: (item: PromptLibraryItem) => void;
  onRename: (item: PromptLibraryItem, name: string) => Promise<void>;
  onDelete: (item: PromptLibraryItem) => void;
  isUpdating?: boolean;
}

function PromptLibrarySidebarItem({
  item,
  isActive,
  onToggleStar,
  onRename,
  onDelete,
  isUpdating = false
}: PromptLibrarySidebarItemProps) {
  const [isRenameOpen, setIsRenameOpen] = useState(false);

  return (
    <>
      <SidebarMenuItem className="group/item relative">
        <SidebarMenuButton
          asChild
          isActive={isActive}
          size="lg"
          className={cn(
            'h-auto rounded-none py-2 pr-1',
            isActive && 'border-l-2 border-l-primary bg-primary/10 data-active:bg-primary/10'
          )}
        >
          <Link
            to={`/prompts/${item.id}`}
            aria-current={isActive ? 'page' : undefined}
            className="flex min-w-0 items-start gap-2"
          >
            <img
              src={promptLibraryAssetUrl(item.filename)}
              alt=""
              className="mt-0.5 size-10 shrink-0 rounded-md border border-border/60 object-cover"
            />
            <div className="min-w-0 flex-1 overflow-hidden group-data-[collapsible=icon]:hidden">
              <div className="flex min-w-0 items-center gap-1">
                <span className="truncate font-medium leading-none">{item.name}</span>
                {item.starred ? (
                  <StarIcon className="size-3 shrink-0 fill-amber-400 text-amber-400" aria-label="Starred" />
                ) : null}
              </div>
              <span className="mt-1 block truncate text-xs font-normal text-muted-foreground">
                {item.width}×{item.height} · {item.modelId.split('/').pop()}
              </span>
            </div>
          </Link>
        </SidebarMenuButton>

        <div className="absolute right-1 top-1.5 flex gap-0.5 opacity-0 transition-opacity group-hover/item:opacity-100 group-focus-within/item:opacity-100">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6"
            aria-label={item.starred ? 'Unstar prompt' : 'Star prompt'}
            disabled={isUpdating}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleStar(item);
            }}
          >
            <StarIcon className={cn('size-3.5', item.starred && 'fill-amber-400 text-amber-400')} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6"
            aria-label="Rename prompt"
            disabled={isUpdating}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setIsRenameOpen(true);
            }}
          >
            <PencilIcon className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 text-destructive hover:text-destructive"
            aria-label="Delete prompt"
            disabled={isUpdating}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onDelete(item);
            }}
          >
            <Trash2Icon className="size-3.5" />
          </Button>
        </div>
      </SidebarMenuItem>

      <RenamePromptDialog
        open={isRenameOpen}
        defaultName={item.name}
        isSubmitting={isUpdating}
        onOpenChange={setIsRenameOpen}
        onSubmit={async (name) => {
          await onRename(item, name);
          setIsRenameOpen(false);
        }}
      />
    </>
  );
}

interface PromptLibrarySidebarProps {
  items: PromptLibraryItem[];
  selectedPromptId?: string;
  isLoading: boolean;
  onToggleStar: (item: PromptLibraryItem) => void;
  onRename: (item: PromptLibraryItem, name: string) => Promise<void>;
  onDelete: (item: PromptLibraryItem) => void;
  isUpdating?: boolean;
}

export function PromptLibrarySidebar({
  items,
  selectedPromptId,
  isLoading,
  onToggleStar,
  onRename,
  onDelete,
  isUpdating = false
}: PromptLibrarySidebarProps) {
  const starredCount = items.filter((item) => item.starred).length;

  if (isLoading) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/15">
        <CardContent className="px-3 py-5 text-sm text-muted-foreground">Loading prompts…</CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/15">
        <CardContent className="space-y-2 px-3 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            No saved prompts yet. Use the Generate panel to create your first image.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <p className="px-0.5 text-xs text-muted-foreground tabular-nums">
        {items.length} saved · {starredCount} starred
      </p>
      <SidebarMenu>
        {items.map((item) => (
          <PromptLibrarySidebarItem
            key={item.id}
            item={item}
            isActive={item.id === selectedPromptId}
            onToggleStar={onToggleStar}
            onRename={onRename}
            onDelete={onDelete}
            isUpdating={isUpdating}
          />
        ))}
      </SidebarMenu>
    </div>
  );
}
