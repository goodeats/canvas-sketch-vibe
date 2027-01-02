import { MoreHorizontalIcon } from 'lucide-react';
import type { RefObject } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

interface TemplateToolbarProps {
  kind: 'new' | 'example' | 'user';
  isDirty: boolean;
  canSave: boolean;
  isPending: boolean;
  isCreating: boolean;
  isSaving: boolean;
  isStartingSketch: boolean;
  /** The Duplicate button or the actions menu. Dialogs hand focus back to it. */
  dialogTriggerRef: RefObject<HTMLButtonElement | null>;
  onCreate: () => void;
  onSave: () => void;
  onStartSketch: () => void;
  onRequestDuplicate: () => void;
  onRequestRename: () => void;
  onRequestDelete: () => void;
}

export function TemplateToolbar({
  kind,
  isDirty,
  canSave,
  isPending,
  isCreating,
  isSaving,
  isStartingSketch,
  dialogTriggerRef,
  onCreate,
  onSave,
  onStartSketch,
  onRequestDuplicate,
  onRequestRename,
  onRequestDelete
}: TemplateToolbarProps) {
  if (kind === 'new') {
    return (
      <Button type="button" disabled={!canSave || isPending} onClick={onCreate}>
        {isCreating ? 'Creating…' : 'Create template'}
      </Button>
    );
  }

  return (
    <>
      {isDirty ? (
        <Badge variant="outline" className="hidden sm:inline-flex">
          Unsaved changes
        </Badge>
      ) : null}
      {kind === 'example' && !isDirty ? (
        <Button
          ref={dialogTriggerRef}
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={onRequestDuplicate}
        >
          Duplicate
        </Button>
      ) : (
        <Button
          type="button"
          variant={isDirty ? 'default' : 'outline'}
          disabled={!isDirty || !canSave || isPending}
          onClick={onSave}
        >
          {isSaving ? 'Saving…' : kind === 'example' ? 'Save a copy' : 'Save'}
        </Button>
      )}
      <Button
        type="button"
        variant={isDirty ? 'outline' : 'default'}
        disabled={isPending}
        onClick={onStartSketch}
      >
        {isStartingSketch ? 'Starting…' : 'Start sketch'}
      </Button>
      {kind === 'user' ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={dialogTriggerRef}
              type="button"
              variant="ghost"
              size="icon"
              aria-label="More template actions"
            >
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={isPending} onSelect={onRequestRename}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isPending} onSelect={onRequestDuplicate}>
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={isPending} onSelect={onRequestDelete}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  );
}
