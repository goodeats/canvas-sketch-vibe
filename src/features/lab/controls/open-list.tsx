import type { StoredRecipeOption } from '@shared/rolls/feed';
import type { LabPresetOption } from '@shared/rolls/lab';
import { Link } from 'react-router';

export function OpenList({
  presets,
  recipes
}: {
  presets?: LabPresetOption[];
  recipes?: StoredRecipeOption[];
}) {
  if (recipes?.length === 0) {
    return <p className="text-muted-foreground text-sm">No saved recipes yet.</p>;
  }

  const options = presets ?? recipes ?? [];
  const kind = presets ? 'preset' : 'recipe';
  return (
    <ul className="grid max-h-72 grid-cols-1 gap-x-3 overflow-y-auto sm:grid-cols-2">
      {options.map(({ name }) => (
        <li key={name} className="min-w-0">
          <Link
            to={`/lab?${kind}=${encodeURIComponent(name)}`}
            className="flex min-h-11 items-center break-all rounded-md px-2 text-sm underline underline-offset-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`${presets ? 'Preset' : 'Stored'} ${name}`}
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
