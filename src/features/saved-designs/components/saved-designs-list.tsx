import { formatCreated } from '@features/rolls/components/roll-time';
import {
  PALETTE_NAME_MAX,
  type PaletteSummary,
  paletteLinkLabel,
  type SavedDesignActionResult,
  type StyleSummary,
  savedDesignPagePath
} from '@shared/saved-designs';
import { PenLine, SwatchBook, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PaletteSwatches } from './palette-swatches';

function SavedDesignCard({ design }: { design: PaletteSummary }) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';
  const renameId = `rename-${design.id}`;

  return (
    <li className="bg-card flex min-w-0 flex-col gap-3 rounded-xl p-4 ring-1 ring-foreground/10">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-base font-medium break-words">
            <Link
              to={savedDesignPagePath(design.id)}
              className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {design.name}
            </Link>
          </h2>
          <p className="text-muted-foreground text-xs">
            {design.colors.length} {design.colors.length === 1 ? 'color' : 'colors'} ·{' '}
            {paletteLinkLabel(design.linkCount)} · updated {formatCreated(design.updatedAt)}
          </p>
        </div>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <input type="hidden" name="designId" value={design.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-lg"
            className="text-muted-foreground hover:text-destructive size-11 shrink-0"
            aria-label={`Delete ${design.name}`}
            onClick={(event) => {
              if (
                !window.confirm(
                  `Delete the “${design.name}” saved design? Linked recipes keep their snapshotted colors.`
                )
              ) {
                event.preventDefault();
              }
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Form>
      </div>

      <Link
        to={savedDesignPagePath(design.id)}
        className="min-w-0 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Open ${design.name}`}
      >
        <PaletteSwatches colors={design.colors} name={design.name} size="lg" />
      </Link>

      <Form method="post" className="flex min-w-0 flex-col gap-2 border-t pt-3">
        <input type="hidden" name="intent" value="rename" />
        <input type="hidden" name="designId" value={design.id} />
        <Label htmlFor={renameId} className="text-xs font-medium">
          Rename
        </Label>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            id={renameId}
            name="name"
            required
            maxLength={PALETTE_NAME_MAX}
            defaultValue={design.name}
            className="min-h-11 min-w-0 flex-1 text-base"
          />
          <Button type="submit" variant="secondary" className="min-h-11 shrink-0" disabled={busy}>
            <PenLine aria-hidden="true" />
            Save name
          </Button>
        </div>
      </Form>
    </li>
  );
}

export function SavedDesignsList({
  designs,
  styles,
  result
}: {
  designs: PaletteSummary[];
  styles: StyleSummary[];
  result?: SavedDesignActionResult | null;
}) {
  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <header className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Saved Designs</h1>
        <p className="text-muted-foreground max-w-2xl text-sm leading-6">
          In{' '}
          <Link className="underline" to="/lab">
            Lab
          </Link>
          , edit a layer’s colors and choose <strong>Save palette</strong>.
        </p>
      </header>

      {result ? (
        <p
          role={result.ok ? 'status' : 'alert'}
          className={
            result.ok
              ? 'text-brand text-sm'
              : 'border-destructive/40 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm'
          }
        >
          {result.message}
        </p>
      ) : null}

      <h2 className="text-lg font-medium">Palettes</h2>
      {designs.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 md:p-6">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <SwatchBook className="size-4" aria-hidden="true" />
            No saved palettes yet
          </h2>
          <p className="text-muted-foreground mt-1 text-sm leading-6">
            Open{' '}
            <Link to="/lab" className="text-foreground underline-offset-4 hover:underline">
              Lab
            </Link>
            , edit a layer palette, and choose <span className="text-foreground">Save palette</span>.
          </p>
        </div>
      ) : (
        <ul className="grid min-w-0 list-none grid-cols-1 gap-4 lg:grid-cols-2">
          {designs.map((design) => (
            <SavedDesignCard key={design.id} design={design} />
          ))}
        </ul>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-medium">Styles</h2>
        {styles.length ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {styles.map((style) => (
              <li key={style.id} className="min-w-0">
                <Link
                  className="bg-card flex flex-col gap-2 rounded-xl p-4 ring-1 ring-foreground/10 hover:bg-muted"
                  to={savedDesignPagePath(style.id)}
                >
                  <span className="font-medium break-words">{style.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {style.surface.map((effect) => effect.type).join(' · ')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-4 text-muted-foreground text-sm">
            No saved styles yet.
          </p>
        )}
      </section>
    </main>
  );
}
