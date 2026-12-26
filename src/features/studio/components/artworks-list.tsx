import { formatCreated } from '@features/rolls/components/roll-time';
import { RollViewer, RollViewerButton } from '@features/rolls/components/roll-viewer';
import { type ArtworkSummary, artworkPath, variantSummary } from '@shared/studio/artworks';
import { useState } from 'react';
import { Link } from 'react-router';

function ArtworkCard({ artwork }: { artwork: ArtworkSummary }) {
  return (
    <Link
      to={artworkPath(artwork.id)}
      className="group bg-card flex min-w-0 flex-col overflow-hidden rounded-xl ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div
        className="bg-muted w-full overflow-hidden"
        style={{ aspectRatio: `${artwork.canvasWidth} / ${artwork.canvasHeight}` }}
      >
        <img
          src={`/api/rolls/${artwork.id}.png`}
          alt={`${artwork.recipe}, seed ${artwork.seed}`}
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.015]"
          loading="lazy"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1 p-3">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <h2 className="truncate text-base font-medium">{artwork.recipe}</h2>
          <span className="text-muted-foreground shrink-0 font-mono text-xs">rev {artwork.revision}</span>
        </div>
        <p className="text-muted-foreground truncate font-mono text-xs">
          {artwork.seed} · engine {artwork.engineVersion}
        </p>
        <p className="text-muted-foreground line-clamp-2 text-sm">
          {artwork.curationNotes || 'No curation notes yet.'}
        </p>
        <p className="text-muted-foreground text-xs">{variantSummary(artwork.variants)}</p>
        <p className="text-muted-foreground text-xs">{formatCreated(artwork.createdAt)}</p>
      </div>
    </Link>
  );
}

export function ArtworksList({ artworks }: { artworks: ArtworkSummary[] }) {
  const [viewing, setViewing] = useState<string | null>(null);
  return (
    <main className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Artworks</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          The sell-side catalog. Every roll is an artwork; open one to see its provenance, add curation notes
          and file variants, and place it in collections, offers, and publications.
        </p>
      </header>
      {artworks.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="text-sm font-medium">No rolls yet</h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Roll a recipe in the{' '}
            <Link to="/lab" className="underline underline-offset-4">
              Lab
            </Link>{' '}
            and it will appear here. The creative feed stays at{' '}
            <Link to="/rolls" className="underline underline-offset-4">
              Rolls
            </Link>
            .
          </p>
        </div>
      ) : (
        <ul className="grid min-w-0 list-none grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {artworks.map((artwork) => (
            <li key={artwork.id} className="relative min-w-0">
              <ArtworkCard artwork={artwork} />
              <RollViewerButton
                roll={artwork}
                onOpen={setViewing}
                className="absolute top-2 right-2 bg-background/90"
              />
            </li>
          ))}
        </ul>
      )}
      <RollViewer rolls={artworks} openId={viewing} onOpenChange={setViewing} />
      <p className="text-muted-foreground text-xs">
        {artworks.length} {artworks.length === 1 ? 'artwork' : 'artworks'}, newest first.
      </p>
    </main>
  );
}
