import { convertingPhotoMessage, PHOTO_FILE_ACCEPT } from '@shared/photo';
import type { LabOpen } from '@shared/rolls/lab';
import { Clapperboard, FolderOpen, ImagePlus, LayoutGrid, Square } from 'lucide-react';
import { type ChangeEvent, type ReactNode, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { OpenList } from './controls/open-list';
import { readLabPng } from './lab-png';
import { LabPresetGallery } from './lab-preset-gallery';

const tileClass =
  'flex min-h-24 min-w-0 flex-col items-start justify-center gap-1 rounded-xl border border-hairline bg-surface-raised p-3 text-left shadow-none outline-none transition-colors hover:bg-state-hover focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-32 sm:p-4';

function TileLabel({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return (
    <>
      <span className="mb-1 text-muted-foreground [&_svg]:size-5">{icon}</span>
      <span className="font-medium text-sm sm:text-base">{title}</span>
      <span className="text-muted-foreground text-xs leading-snug sm:text-sm">{description}</span>
    </>
  );
}

export function LabStart({
  presets,
  recipes,
  canResume,
  onBlank,
  onImage,
  onResume
}: Pick<LabOpen, 'presets' | 'recipes'> & {
  canResume: boolean;
  onBlank: () => void;
  onImage: (uri: string) => void;
  onResume: () => void;
}) {
  const [list, setList] = useState<'presets' | 'recipes' | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [readingImage, setReadingImage] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function openImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImageError(null);
    setReadingImage(true);
    try {
      onImage(await readLabPng(file));
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Could not open that photo.');
    } finally {
      setReadingImage(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pt-6 pb-8 sm:px-8 sm:pt-12">
      <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Start a piece</h1>
        <Button
          type="button"
          variant="ghost"
          size="comfortable"
          disabled={readingImage}
          onClick={canResume ? onResume : onBlank}
        >
          {canResume ? 'Resume canvas' : 'Skip to editor'}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <button type="button" className={tileClass} disabled={readingImage} onClick={onBlank}>
          <TileLabel
            icon={<Square aria-hidden="true" />}
            title="Blank canvas"
            description="Start with a 9:16 canvas."
          />
        </button>
        <button
          type="button"
          className={cn(tileClass, list === 'presets' && 'border-ring')}
          aria-expanded={list === 'presets'}
          aria-controls={list === 'presets' ? 'lab-start-list' : undefined}
          disabled={readingImage}
          onClick={() => setList(list === 'presets' ? null : 'presets')}
        >
          <TileLabel
            icon={<LayoutGrid aria-hidden="true" />}
            title="From a preset"
            description="Start from a ready-made recipe."
          />
        </button>
        <button
          type="button"
          className={tileClass}
          disabled={readingImage}
          onClick={() => input.current?.click()}
        >
          <TileLabel
            icon={<ImagePlus aria-hidden="true" />}
            title="From an image"
            description="Sample colors from any photo — auto-converted and resized."
          />
        </button>
        <Link to="/docs/mcp#sequences-over-mcp" className={tileClass}>
          <TileLabel
            icon={<Clapperboard aria-hidden="true" />}
            title="Animation"
            description="Learn how to render a sequence of frames."
          />
        </Link>
        <button
          type="button"
          className={cn(tileClass, list === 'recipes' && 'border-ring')}
          aria-expanded={list === 'recipes'}
          aria-controls={list === 'recipes' ? 'lab-start-list' : undefined}
          disabled={readingImage}
          onClick={() => setList(list === 'recipes' ? null : 'recipes')}
        >
          <TileLabel
            icon={<FolderOpen aria-hidden="true" />}
            title="Open a saved recipe"
            description="Keep working from a recipe in your library."
          />
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept={PHOTO_FILE_ACCEPT}
        aria-label="Choose a photo"
        hidden
        onChange={(event) => void openImage(event)}
      />
      {readingImage ? (
        <p role="status" className="mt-3 text-muted-foreground text-sm">
          {convertingPhotoMessage()}
        </p>
      ) : null}
      {imageError ? (
        <p role="alert" className="mt-3 text-destructive text-sm">
          {imageError}
        </p>
      ) : null}
      {list ? (
        <section
          id="lab-start-list"
          aria-labelledby="lab-start-list-title"
          className="mt-4 rounded-xl border p-3 sm:p-4"
        >
          <h2 id="lab-start-list-title" className="mb-2 font-semibold text-base">
            {list === 'presets' ? 'Presets' : 'Saved recipes'}
          </h2>
          {list === 'presets' ? <LabPresetGallery presets={presets} /> : <OpenList recipes={recipes} />}
        </section>
      ) : null}
    </main>
  );
}
