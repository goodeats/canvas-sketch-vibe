import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { type DocsNavItem, docsNavBySection } from '../docs-nav';
import { extractMarkdownHeadings } from '../heading-slug';
import { IN_APP_DOCS, type InAppDocKey } from '../in-app-docs';

const pageLinkClass =
  'flex min-h-11 items-center rounded-md px-2 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-medium';

const sectionLinkClass =
  'flex min-h-11 items-center rounded-md px-2 pl-4 text-sm text-muted-foreground hover:bg-accent hover:text-foreground';

function scrollToHeading(id: string) {
  const el = document.getElementById(id);
  if (!el) {
    return;
  }
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const url = new URL(window.location.href);
  url.hash = id;
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

function PageSections({ item, onNavigate }: { item: DocsNavItem; onNavigate?: () => void }) {
  const headings = extractMarkdownHeadings(IN_APP_DOCS[item.key].source).filter((h) => h.depth === 2);
  if (headings.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-col gap-0.5 pb-1">
      {headings.map((heading) => {
        const href = `${item.path}#${heading.id}`;
        return (
          <li key={heading.id}>
            <Link
              to={href}
              className={sectionLinkClass}
              onClick={(event) => {
                event.preventDefault();
                scrollToHeading(heading.id);
                onNavigate?.();
              }}
            >
              {heading.text}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function DocsSectionNav({
  current,
  onNavigate,
  className
}: {
  current: InAppDocKey;
  onNavigate?: () => void;
  className?: string;
}) {
  const groups = docsNavBySection();

  return (
    <nav aria-label="Docs sections" className={cn('flex min-w-0 flex-col gap-4', className)}>
      {groups.map((group) => (
        <div key={group.section} className="flex flex-col gap-1">
          <h2 className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {group.label}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = item.key === current;
              return (
                <li key={item.key}>
                  <Link
                    to={item.path}
                    className={pageLinkClass}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onNavigate?.()}
                  >
                    {item.title}
                  </Link>
                  {active ? <PageSections item={item} onNavigate={onNavigate} /> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
