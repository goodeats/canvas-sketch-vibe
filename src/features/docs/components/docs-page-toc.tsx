import { ChevronDown } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { getDocsNavItem } from '../docs-nav';
import type { DocHeading } from '../heading-slug';
import { extractMarkdownHeadings } from '../heading-slug';
import { IN_APP_DOCS, type InAppDocKey } from '../in-app-docs';
import { scrollToHeading } from '../scroll-to-heading';

const tocLinkClass =
  'block min-h-11 rounded-md px-2 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground';

function headingHref(path: string, id: string) {
  return `${path}#${id}`;
}

function pageHeadings(doc: InAppDocKey) {
  const path = getDocsNavItem(doc).path;
  const headings = extractMarkdownHeadings(IN_APP_DOCS[doc].source);
  return { path, headings };
}

function TocLinks({
  path,
  headings,
  onNavigate,
  dense
}: {
  path: string;
  headings: ReadonlyArray<DocHeading>;
  onNavigate?: () => void;
  dense?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {headings.map((heading) => (
        <li key={heading.id}>
          <Link
            to={headingHref(path, heading.id)}
            className={cn(tocLinkClass, dense && 'min-h-9 py-1.5 text-xs', heading.depth === 3 && 'pl-4')}
            onClick={(event) => {
              event.preventDefault();
              scrollToHeading(heading.id);
              onNavigate?.();
            }}
          >
            {heading.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Sticky on-page TOC for wide screens (h2 + h3). Hidden below `xl`. */
export function DocsPageToc({ current }: { current: InAppDocKey }) {
  const { path, headings } = pageHeadings(current);
  if (headings.length === 0) {
    return null;
  }

  return (
    <aside className="sticky top-[var(--app-topbar,0px)] hidden w-52 shrink-0 xl:block" data-docs-toc="wide">
      <div className="max-h-[calc(100dvh-var(--app-topbar,0px)-1.5rem)] overflow-y-auto pl-2">
        <nav aria-label="On this page" className="flex flex-col gap-2">
          <h2 className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            On this page
          </h2>
          <TocLinks path={path} headings={headings} dense />
        </nav>
      </div>
    </aside>
  );
}

/**
 * Phone-only collapsible heading menu at the top of the article.
 * Page-to-page nav stays in the Docs menu drawer.
 */
export function DocsOnThisPageMenu({ current }: { current: InAppDocKey }) {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const { path, headings } = pageHeadings(current);
  if (headings.length === 0) {
    return null;
  }

  return (
    <details ref={detailsRef} className="group rounded-lg border md:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        On this page
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <nav aria-label="On this page" className="border-t px-1 py-2">
        <TocLinks
          path={path}
          headings={headings}
          onNavigate={() => {
            if (detailsRef.current) {
              detailsRef.current.open = false;
            }
          }}
        />
      </nav>
    </details>
  );
}
