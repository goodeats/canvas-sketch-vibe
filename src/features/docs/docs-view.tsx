import { RollsShell } from '@features/rolls/components/rolls-shell';
import { BookOpen, BookOpenText, Compass, GraduationCap, History, Layers, Menu, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { DocsOnThisPageMenu, DocsPageToc } from './components/docs-page-toc';
import { DocsPrevNext } from './components/docs-prev-next';
import { DocsSectionNav } from './components/docs-section-nav';
import { MarkdownDoc } from './components/markdown-doc';
import { getDocsNavItem } from './docs-nav';
import { IN_APP_DOCS, type InAppDocKey } from './in-app-docs';

const learnLinkClass =
  'flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent aria-[current=page]:bg-accent';

const learnItems = [
  { key: 'docs', to: '/docs', label: 'Docs', icon: BookOpen },
  { key: 'gettingStarted', to: '/docs/getting-started', label: 'Getting started', icon: Compass },
  { key: 'glossary', to: '/docs/glossary', label: 'Glossary', icon: BookOpenText },
  { key: 'techStack', to: '/docs/tech-stack', label: 'Tech stack', icon: Layers },
  { key: 'releases', to: '/docs/releases', label: 'Releases', icon: History },
  { key: 'guides', to: '/guides', label: 'Guides', icon: GraduationCap }
] as const satisfies ReadonlyArray<{
  key: InAppDocKey;
  to: string;
  label: string;
  icon: typeof BookOpen;
}>;

const guideDocKeys: ReadonlyArray<InAppDocKey> = [
  'guides',
  'guideFirstImage',
  'guideConnectMcp',
  'guideExportAndPrint'
];

function isGuideDoc(doc: InAppDocKey) {
  return guideDocKeys.includes(doc);
}

function LearnPanel({ current }: { current: InAppDocKey }) {
  return (
    <section className="flex flex-col gap-3 p-4">
      <h2 className="text-sm font-medium">Learn</h2>
      <nav aria-label="Learn" className="flex flex-col gap-1">
        {learnItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              to={item.to}
              className={learnLinkClass}
              aria-current={current === item.key ? 'page' : undefined}
            >
              <Icon aria-hidden="true" className="size-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </section>
  );
}

/**
 * Phone docs menu as a fixed drawer (not Radix Sheet). AppPanels already owns
 * nested Sheets for chrome; another Dialog inside the page content does not open.
 */
function DocsMenuDrawer({ current }: { current: InAppDocKey }) {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previouslyFocused = openerRef.current;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>('a[href], button:not([disabled])');
    focusable?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        previouslyFocused?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  return (
    <div className="md:hidden">
      <Button
        ref={openerRef}
        type="button"
        variant="outline"
        className="min-h-11 w-full justify-start gap-2"
        aria-expanded={open}
        aria-controls="docs-menu-sheet"
        onClick={() => setOpen(true)}
      >
        <Menu aria-hidden="true" className="size-4" />
        Docs menu
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            className="absolute inset-0 bg-black/10 supports-backdrop-filter:backdrop-blur-xs"
            aria-label="Dismiss docs menu"
            onClick={close}
          />
          <div
            ref={panelRef}
            id="docs-menu-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="absolute inset-y-0 left-0 flex w-[min(100%,20rem)] flex-col border-r bg-popover text-popover-foreground shadow-lg"
          >
            <div className="flex items-start justify-between gap-2 border-b px-2 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pr-2">
              <div className="px-2 py-3">
                <h2 id={titleId} className="font-heading text-base font-medium">
                  Docs menu
                </h2>
                <p className="text-sm text-muted-foreground">Browse docs and guides by section.</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 size-11 shrink-0"
                aria-label="Close docs menu"
                onClick={close}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
              <DocsSectionNav current={current} onNavigate={close} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function useScrollToHash() {
  const location = useLocation();

  useEffect(() => {
    const id = location.hash.replace(/^#/, '');
    if (!id) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);
}

export function DocsView({ doc, staging }: { doc: InAppDocKey; staging: boolean }) {
  const page = IN_APP_DOCS[doc];
  const navItem = getDocsNavItem(doc);
  useScrollToHash();

  return (
    <RollsShell
      section={isGuideDoc(doc) ? 'guides' : 'docs'}
      starred={false}
      staging={staging}
      headerTitle={<span className="page-title">{navItem.title}</span>}
      right={<LearnPanel current={isGuideDoc(doc) ? 'guides' : doc} />}
    >
      <main className="library-page md:flex-row md:items-start">
        <aside className="sticky top-[var(--app-topbar,0px)] hidden w-56 shrink-0 border-hairline md:block md:border-r md:pr-4 lg:w-64">
          <div className="max-h-[calc(100dvh-var(--app-topbar,0px)-1.5rem)] overflow-y-auto pr-2">
            <DocsSectionNav current={doc} />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <DocsMenuDrawer current={doc} />
          <DocsOnThisPageMenu current={doc} />
          <div className="flex min-w-0 flex-1 items-start gap-6">
            <article className="mx-auto w-full min-w-0 max-w-3xl" data-docs-path={navItem.path}>
              <MarkdownDoc source={page.source} images={page.images} />
              <DocsPrevNext current={doc} />
            </article>
            <DocsPageToc current={doc} />
          </div>
        </div>
      </main>
    </RollsShell>
  );
}
