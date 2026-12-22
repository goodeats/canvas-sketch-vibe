import type { StoredRecipeOption } from '@shared/rolls/feed';
import { Link } from 'react-router';

export function OpenList({ recipes }: { recipes: StoredRecipeOption[] }) {
  if (recipes.length === 0) {
    return <p className="text-muted-foreground text-sm">No saved recipes yet.</p>;
  }

  return (
    <ul className="grid max-h-72 grid-cols-1 gap-x-3 overflow-y-auto sm:grid-cols-2">
      {recipes.map(({ id, name }) => (
        <li key={id} className="min-w-0">
          <Link
            to={`/lab?recipe=${encodeURIComponent(name)}`}
            className="flex min-h-11 items-center break-all rounded-md px-2 text-sm underline underline-offset-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Stored ${name}`}
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
