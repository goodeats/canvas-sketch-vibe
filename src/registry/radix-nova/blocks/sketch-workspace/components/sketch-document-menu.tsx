import { ChevronDownIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  resolveEditorMenuItems,
  type EditorActionRenderContext
} from '@features/editor/components/editor-action-registry';

interface SketchDocumentMenuProps {
  ctx: EditorActionRenderContext;
  onOpenMetadata: () => void;
}

export function SketchDocumentMenu({ ctx, onOpenMetadata }: SketchDocumentMenuProps) {
  const menuItems = resolveEditorMenuItems(ctx);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Sketch
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onOpenMetadata}>Metadata & mode</DropdownMenuItem>
        <DropdownMenuSeparator />
        {menuItems.map((item) => (
          <DropdownMenuItem
            key={item.id}
            disabled={item.disabled}
            variant={item.variant}
            onSelect={item.onSelect}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
