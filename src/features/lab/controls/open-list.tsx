import type { StoredRecipeOption } from '@shared/rolls/feed';
import type { LabPresetOption } from '@shared/rolls/lab';
import { DEFAULT_ASPECT_PRESET } from '@shared/sketch';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';

export function OpenList({
  presets,
  recipes,
  onBlank
}: {
  presets: LabPresetOption[];
  recipes: StoredRecipeOption[];
  onBlank: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Choose a starting recipe or start blank. Nothing is saved until you say so.
      </p>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Start blank</h2>
        <Button type="button" variant="outline" className="min-h-11 justify-start" onClick={onBlank}>
          Blank {DEFAULT_ASPECT_PRESET.label} — {DEFAULT_ASPECT_PRESET.width}×{DEFAULT_ASPECT_PRESET.height}
        </Button>
      </section>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Presets</h2>
        {presets.map((preset) => (
          <Link
            key={preset.name}
            to={`/lab?preset=${encodeURIComponent(preset.name)}`}
            className="inline-flex min-h-11 min-w-0 items-center text-base underline"
          >
            Preset {preset.name}
          </Link>
        ))}
      </section>
      <section className="flex min-w-0 flex-col gap-1">
        <h2 className="font-medium text-sm">Stored recipes</h2>
        {recipes.length === 0 ? (
          <p className="text-muted-foreground text-sm">No stored recipes yet.</p>
        ) : null}
        {recipes.map((recipe) => (
          <Link
            key={recipe.id}
            to={`/lab?recipe=${encodeURIComponent(recipe.name)}`}
            className="inline-flex min-h-11 min-w-0 items-center text-base underline"
          >
            Stored {recipe.name}
          </Link>
        ))}
      </section>
    </div>
  );
}
