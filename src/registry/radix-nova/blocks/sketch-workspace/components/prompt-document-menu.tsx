import { ChevronDownIcon, StarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

export interface PromptDocumentMenuProps {
  hasSelection: boolean;
  isStarred?: boolean;
  isUpdating?: boolean;
  onToggleStar?: () => void;
  onRename?: () => void;
  onDelete?: () => void;
}

export function PromptDocumentMenu({
  hasSelection,
  isStarred = false,
  isUpdating = false,
  onToggleStar,
  onRename,
  onDelete
}: PromptDocumentMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={!hasSelection || isUpdating}>
          Prompt
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={isUpdating} onSelect={onToggleStar}>
          <StarIcon
            data-icon="inline-start"
            className={isStarred ? 'fill-amber-400 text-amber-400' : undefined}
          />
          {isStarred ? 'Unstar' : 'Star'}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isUpdating} onSelect={onRename}>
          Rename
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={isUpdating} onSelect={onDelete}>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
