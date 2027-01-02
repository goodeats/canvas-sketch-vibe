import {
  type EditorActionRenderContext,
  resolveEditorMenuItems
} from '@features/editor/components/editor-action-registry';
import { ChevronDownIcon } from 'lucide-react';
import { type RefObject, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

interface SketchDocumentMenuProps {
  ctx: EditorActionRenderContext;
  onOpenMetadata: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

export function SketchDocumentMenu({ ctx, onOpenMetadata, triggerRef }: SketchDocumentMenuProps) {
  const menuItems = resolveEditorMenuItems({ ...ctx, menuTriggerRef: triggerRef });
  const keepFocusRef = useRef(false);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={triggerRef} type="button" variant="outline" size="sm">
          Sketch
          <ChevronDownIcon data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          if (!keepFocusRef.current) {
            return;
          }
          keepFocusRef.current = false;
          event.preventDefault();
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            keepFocusRef.current = true;
            onOpenMetadata();
          }}
        >
          Metadata & mode
        </DropdownMenuItem>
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
