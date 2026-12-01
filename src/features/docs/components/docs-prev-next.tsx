import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { getDocsNavNeighbors } from '../docs-nav';
import type { InAppDocKey } from '../in-app-docs';

const linkClass =
  'flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent';

export function DocsPrevNext({ current }: { current: InAppDocKey }) {
  const { prev, next } = getDocsNavNeighbors(current);
  if (!prev && !next) {
    return null;
  }

  return (
    <nav
      aria-label="Previous and next"
      className="mt-10 flex min-w-0 flex-col gap-3 border-t pt-6 sm:flex-row sm:items-stretch sm:justify-between"
    >
      {prev ? (
        <Link to={prev.path} className={linkClass} rel="prev">
          <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">Previous</span>
            <span className="truncate font-medium">{prev.title}</span>
          </span>
        </Link>
      ) : (
        <span className="hidden flex-1 sm:block" aria-hidden="true" />
      )}
      {next ? (
        <Link to={next.path} className={`${linkClass} sm:ml-auto sm:justify-end`} rel="next">
          <span className="flex min-w-0 flex-col sm:items-end">
            <span className="text-xs text-muted-foreground">Next</span>
            <span className="truncate font-medium">{next.title}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      ) : null}
    </nav>
  );
}
