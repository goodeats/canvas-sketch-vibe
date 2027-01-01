import { importPromptLibraryItemToSketch } from '@features/generation/api/generation-client';
import { usePromptLibrary } from '@features/generation/hooks/use-generation';
import { buildLayerSourceImageUpload } from '@features/sketches/lib/prepare-sketch-image-upload';
import { promptLibraryAssetUrl } from '@shared/generation';
import { addLayerSourceImage, type LayerSourceImage } from '@shared/sketch';
import { StarIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface StarredPromptImportPopoverProps {
  sketchId: string | undefined;
  sourceImages: LayerSourceImage[];
  onImport: (next: LayerSourceImage[]) => void;
  onFirstImport?: () => void;
  disabled?: boolean;
}

export function StarredPromptImportPopover({
  sketchId,
  sourceImages,
  onImport,
  onFirstImport,
  disabled = false
}: StarredPromptImportPopoverProps) {
  const libraryQuery = usePromptLibrary();
  const starredItems = (libraryQuery.data?.items ?? []).filter((item) => item.starred);

  const handleImport = async (libraryId: string) => {
    if (!sketchId) {
      toast.error('Save the sketch before importing an image.');
      return;
    }

    try {
      const uploaded = await importPromptLibraryItemToSketch(sketchId, libraryId);
      const prepared = {
        file: new File([], uploaded.originalFileName ?? 'image.png'),
        compressed: false,
        originalBytes: uploaded.sizeBytes ?? 0,
        finalBytes: uploaded.sizeBytes ?? 0,
        originalFileName: uploaded.originalFileName ?? 'image.png',
        uploadFileName: uploaded.originalFileName ?? 'image.png'
      };
      const next = addLayerSourceImage(sourceImages, buildLayerSourceImageUpload(uploaded, prepared));
      onImport(next);

      if (sourceImages.length === 0) {
        onFirstImport?.();
      }

      toast.success('Starred prompt imported.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Import failed.');
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-6 text-muted-foreground hover:text-foreground"
          aria-label="Import starred prompt"
          title={sketchId ? 'Import starred prompt' : 'Save sketch before importing'}
          disabled={disabled || !sketchId || starredItems.length === 0}
        >
          <StarIcon className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Starred prompts" align="end" className="w-72 p-2">
        <p className="px-1 pb-2 text-xs font-medium">Starred prompts</p>
        {libraryQuery.isLoading ? (
          <p className="px-1 text-xs text-muted-foreground">Loading…</p>
        ) : starredItems.length === 0 ? (
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Star prompts in the Prompts workspace to import them here.
          </p>
        ) : (
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {starredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left hover:bg-muted"
                onClick={() => void handleImport(item.id)}
              >
                <img
                  src={promptLibraryAssetUrl(item.filename)}
                  alt=""
                  className="size-10 shrink-0 rounded border object-cover"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{item.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{item.prompt}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
