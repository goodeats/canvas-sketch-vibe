import { aspectPresetFor } from '@shared/sketch';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { RecipeDraft } from '../lab-draft';

export function InspectorScopeTabs({ recipe }: { recipe?: RecipeDraft }) {
  if (recipe) {
    const { width, height, background } = recipe.canvas;
    return (
      <TabsList
        aria-label="Inspector scope"
        className="h-auto w-full flex-col items-stretch gap-1 rounded-none bg-transparent p-2 pb-0"
      >
        <TabsTrigger
          value="piece"
          className="min-h-14 justify-start gap-2 border-hairline data-active:bg-muted"
        >
          <span className="size-7 shrink-0 rounded-md border" style={{ backgroundColor: background }} />
          <span className="min-w-0 text-left">
            {recipe.name && <span className="sr-only">Piece </span>}
            <span className="block truncate">{recipe.name || 'Piece'}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {aspectPresetFor(width, height)?.value ?? 'Custom'} · {width}×{height}
            </span>
          </span>
        </TabsTrigger>
        <TabsTrigger
          value="layers"
          className="min-h-11 justify-start data-active:bg-muted pointer-fine:min-h-9"
        >
          Layers
        </TabsTrigger>
      </TabsList>
    );
  }
  return (
    <TabsList aria-label="Inspector scope" className="w-full min-h-[50px] lg:pointer-fine:min-h-9">
      <TabsTrigger className="h-full" value="piece">
        Piece
      </TabsTrigger>
      <TabsTrigger className="h-full" value="layers">
        Layers
      </TabsTrigger>
    </TabsList>
  );
}
