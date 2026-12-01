import { formatCreated } from '@features/rolls/components/roll-time';
import {
  PALETTE_NAME_MAX,
  type PaletteSummary,
  paletteLinkLabel,
  SAVED_DESIGNS_PATH,
  type SavedDesignActionResult
} from '@shared/saved-designs';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { Form, Link, useNavigation } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PaletteSwatches } from './palette-swatches';

export function SavedDesignDetailView({
  design,
  result
}: {
  design: PaletteSummary;
  result?: SavedDesignActionResult | null;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== 'idle';

  return (
    <main className="flex min-w-0 flex-col gap-6 p-4 md:p-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 min-h-11">
          <Link to={SAVED_DESIGNS_PATH}>
            <ArrowLeft aria-hidden="true" />
            Saved designs
          </Link>
        </Button>
      </div>

      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{design.name}</h1>
          <Badge variant="secondary">{paletteLinkLabel(design.linkCount)}</Badge>
        </div>
        <p className="text-muted-foreground text-sm leading-6">
          A named palette. Rename it or delete it here. Apply it from Lab on the layer you are editing — this
          page has no “Use in Lab” shortcut in v1.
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

      <section aria-labelledby="palette-swatches-heading" className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="palette-swatches-heading" className="text-sm font-medium">
            Swatches
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            {design.colors.length} {design.colors.length === 1 ? 'color' : 'colors'} in order.
          </p>
        </div>
        <PaletteSwatches colors={design.colors} name={design.name} size="lg" />
        <ul className="grid min-w-0 list-none grid-cols-1 gap-2 sm:grid-cols-2">
          {design.colors.map((color, index) => (
            <li
              key={`${color}-${index}`}
              className="bg-card flex min-w-0 items-center gap-3 rounded-lg border p-2.5"
            >
              <span
                className="size-11 shrink-0 rounded-md border border-input"
                style={{ backgroundColor: color }}
                aria-hidden
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-muted-foreground text-xs">Swatch {index + 1}</span>
                <span className="font-mono text-sm uppercase">{color}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="rename-heading" className="flex min-w-0 flex-col gap-3 border-t pt-6">
        <div className="flex flex-col gap-1">
          <h2 id="rename-heading" className="text-sm font-medium">
            Rename
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Names are unique among saved palettes. Linked recipes keep using this palette by id.
          </p>
        </div>
        <Form method="post" className="flex min-w-0 flex-col gap-3">
          <input type="hidden" name="intent" value="rename" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="saved-design-name">Name</Label>
            <Input
              id="saved-design-name"
              name="name"
              required
              maxLength={PALETTE_NAME_MAX}
              defaultValue={design.name}
              className="min-h-11 text-base"
            />
          </div>
          <div>
            <Button type="submit" className="min-h-11" disabled={busy}>
              Save name
            </Button>
          </div>
        </Form>
      </section>

      <section
        aria-labelledby="delete-saved-design-heading"
        className="flex min-w-0 flex-col gap-2 border-t pt-6"
      >
        <h2 id="delete-saved-design-heading" className="text-sm font-medium">
          Delete saved design
        </h2>
        <p className="text-muted-foreground text-sm leading-6">
          This removes the named palette and its live links. Recipes keep the hex colors they already
          snapshotted.
        </p>
        <Form method="post">
          <input type="hidden" name="intent" value="delete" />
          <Button
            type="submit"
            variant="outline"
            className="text-destructive hover:text-destructive min-h-11"
            disabled={busy}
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
            Delete this saved design
          </Button>
        </Form>
      </section>

      <p className="text-muted-foreground text-xs">Created {formatCreated(design.createdAt)}</p>
    </main>
  );
}
