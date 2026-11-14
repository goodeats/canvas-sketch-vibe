import { PANEL_COOKIE_MAX_AGE_SECONDS, PANEL_RIGHT_COOKIE } from '@shared/theme';
import { Menu, PanelLeft, PanelRight, X } from 'lucide-react';
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

export type AppPanelTab = {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
  current: boolean;
};

export type AppPanelsLayout = 'auto' | 'phone' | 'desktop';

const RIGHT_SNAPS = [0.55, 0.92];

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

function useSwipeClose(axis: 'x' | 'y', onClose: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (event: ReactPointerEvent) => {
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerUp: (event: ReactPointerEvent) => {
      const origin = start.current;
      start.current = null;
      if (!origin) return;
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      if (axis === 'x' && dx < -64 && Math.abs(dx) > Math.abs(dy)) onClose();
      if (axis === 'y' && dy > 64 && Math.abs(dy) > Math.abs(dx)) onClose();
    }
  };
}

function returnFocus(opener: RefObject<HTMLElement | null>) {
  return (event: { preventDefault(): void }) => {
    const target = opener.current;
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
}

function writeRightCookie(open: boolean) {
  // biome-ignore lint/suspicious/noDocumentCookie: same document.cookie write as sidebar_state, which the root loader reads
  document.cookie = `${PANEL_RIGHT_COOKIE}=${open}; path=/; max-age=${PANEL_COOKIE_MAX_AGE_SECONDS}`;
}

export function AppPanels({
  left,
  right,
  children,
  tabs,
  brand,
  defaultLeftOpen = true,
  defaultRightOpen = false,
  layout = 'auto',
  className
}: {
  left: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  tabs: AppPanelTab[];
  brand?: ReactNode;
  defaultLeftOpen?: boolean;
  defaultRightOpen?: boolean;
  /** Stories pin a width. Production follows the viewport. */
  layout?: AppPanelsLayout;
  className?: string;
}) {
  return (
    <SidebarProvider
      defaultOpen={defaultLeftOpen}
      keyboardShortcut={false}
      data-layout={layout}
      className={cn('app-panels max-w-full bg-background', className)}
      style={{ '--sidebar-width-icon': '4.75rem' } as CSSProperties}
    >
      <AppPanelsFrame
        left={left}
        right={right}
        tabs={tabs}
        brand={brand}
        defaultRightOpen={defaultRightOpen}
        layout={layout}
      >
        {children}
      </AppPanelsFrame>
    </SidebarProvider>
  );
}

function AppPanelsFrame({
  left,
  right,
  children,
  tabs,
  brand,
  defaultRightOpen,
  layout
}: {
  left: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  tabs: AppPanelTab[];
  brand?: ReactNode;
  defaultRightOpen: boolean;
  layout: AppPanelsLayout;
}) {
  const { open: leftOpen, setOpen: setLeftOpen } = useSidebar();
  const [rightOpen, setRightOpen] = useState(defaultRightOpen);
  const [leftOverlay, setLeftOverlay] = useState(false);
  const [rightOverlay, setRightOverlay] = useState(false);
  const [snap, setSnap] = useState<number | string | null>(RIGHT_SNAPS[0] ?? 0.55);
  const leftOpener = useRef<HTMLElement | null>(null);
  const rightOpener = useRef<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);
  const navTitleId = useId();
  const detailsTitleId = useId();
  const belowLg = useMediaQuery('(max-width: 1023px)');
  const belowMd = useMediaQuery('(max-width: 767px)');
  const overlay = layout === 'phone' ? true : layout === 'desktop' ? false : belowLg;
  const phone = layout === 'phone' ? true : layout === 'desktop' ? false : belowMd;

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (!overlay) {
      setLeftOverlay(false);
      setRightOverlay(false);
    }
  }, [overlay]);

  function toggleLeft(opener: HTMLElement) {
    leftOpener.current = opener;
    if (overlay) {
      setLeftOverlay((open) => !open);
      return;
    }
    setLeftOpen(!leftOpen);
  }

  function toggleRight(opener: HTMLElement) {
    rightOpener.current = opener;
    if (overlay) {
      setRightOverlay((open) => !open);
      if (!rightOverlay) setSnap(RIGHT_SNAPS[0] ?? 0.55);
      return;
    }
    setRightOpen((open) => {
      const next = !open;
      writeRightCookie(next);
      return next;
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (event.key.toLowerCase() === 'b') {
        event.preventDefault();
        const button = document.querySelector<HTMLElement>('[data-panel-toggle="left"]');
        if (button) toggleLeft(button);
        return;
      }
      if (event.key === '.') {
        event.preventDefault();
        const button = document.querySelector<HTMLElement>('[data-panel-toggle="right"]');
        if (button) toggleRight(button);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const leftExpanded = overlay ? leftOverlay : leftOpen;
  const rightExpanded = overlay ? rightOverlay : rightOpen;
  const leftLabel = leftExpanded ? 'Close navigation' : 'Open navigation';
  const rightLabel = rightExpanded ? 'Close details' : 'Open details';
  const closeLeftSwipe = useSwipeClose('x', () => setLeftOverlay(false));

  return (
    <>
      <a
        href="#rolls-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside
        id="app-nav-docked"
        aria-label="Navigation"
        data-panel="left"
        data-state={leftOpen ? 'expanded' : 'collapsed'}
        data-collapsible={leftOpen ? '' : 'icon'}
        className={cn(
          'app-docked group sticky top-0 h-svh shrink-0 p-2',
          leftOpen ? 'w-[17rem]' : 'w-[4.75rem]'
        )}
      >
        <div className="flex h-full min-h-0 flex-col overflow-hidden">{left}</div>
      </aside>
      <div className="app-main flex min-h-svh min-w-0 flex-1 flex-col bg-background pb-[var(--app-tabbar)]">
        <header
          data-panels-ready={ready ? 'true' : 'false'}
          className="app-topbar sticky top-0 z-30 flex shrink-0 flex-col justify-end border-b bg-background/90 backdrop-blur"
        >
          <div className="flex h-12 items-center gap-1 px-1">
            <Button
              type="button"
              variant="ghost"
              data-panel-toggle="left"
              className="size-11"
              aria-label={leftLabel}
              aria-expanded={leftExpanded}
              aria-controls={overlay ? 'app-nav-sheet' : 'app-nav-docked'}
              onClick={(event) => toggleLeft(event.currentTarget)}
            >
              <PanelLeft />
            </Button>
            <div className="app-top-mark min-w-0 items-center gap-2">{brand}</div>
            <div className="ml-auto">
              <Button
                type="button"
                variant="ghost"
                data-panel-toggle="right"
                className="size-11"
                aria-label={rightLabel}
                aria-expanded={rightExpanded}
                aria-controls={
                  phone ? 'app-details-drawer' : overlay ? 'app-details-sheet' : 'app-details-docked'
                }
                onClick={(event) => toggleRight(event.currentTarget)}
              >
                <PanelRight />
              </Button>
            </div>
          </div>
        </header>
        <div id="rolls-content" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          {children}
        </div>
      </div>
      <aside
        id="app-details-docked"
        aria-label="Details"
        data-panel="right"
        data-state={rightOpen ? 'expanded' : 'collapsed'}
        data-collapsible={rightOpen ? '' : 'icon'}
        className={cn(
          'app-docked sticky top-0 h-svh shrink-0 p-2',
          rightOpen ? 'w-[23.5rem]' : 'w-[4.75rem]'
        )}
      >
        <div className="app-panel-card flex h-full min-h-0 flex-col overflow-y-auto border bg-background">
          {rightOpen ? (
            right
          ) : (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="ghost"
                className="size-11"
                aria-label="Expand details"
                onClick={(event) => toggleRight(event.currentTarget)}
              >
                <PanelRight />
              </Button>
            </div>
          )}
        </div>
      </aside>
      <Sheet open={overlay && leftOverlay} onOpenChange={setLeftOverlay}>
        <SheetContent
          id="app-nav-sheet"
          side="left"
          showCloseButton={false}
          data-presentation="sheet"
          className="w-[min(100%,20rem)] gap-0 bg-sidebar p-0 text-sidebar-foreground"
          onCloseAutoFocus={returnFocus(leftOpener)}
          {...closeLeftSwipe}
          aria-describedby={navTitleId}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
            <SheetDescription id={navTitleId}>Pages, theme, and sign out.</SheetDescription>
          </SheetHeader>
          <div className="flex justify-end p-2">
            <Button
              type="button"
              variant="ghost"
              className="size-11"
              aria-label="Close navigation"
              onClick={() => setLeftOverlay(false)}
            >
              <X />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{left}</div>
        </SheetContent>
      </Sheet>
      {phone ? (
        <Drawer
          open={rightOverlay}
          onOpenChange={setRightOverlay}
          snapPoints={[...RIGHT_SNAPS]}
          activeSnapPoint={snap}
          setActiveSnapPoint={setSnap}
          dismissible
          modal
        >
          <DrawerContent
            id="app-details-drawer"
            data-presentation="drawer"
            className="h-[100dvh] pb-[env(safe-area-inset-bottom)]"
            onCloseAutoFocus={returnFocus(rightOpener)}
            aria-describedby={detailsTitleId}
          >
            <DrawerHeader className="sr-only">
              <DrawerTitle>Details</DrawerTitle>
              <DrawerDescription id={detailsTitleId}>Context for this page.</DrawerDescription>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">{right}</div>
          </DrawerContent>
        </Drawer>
      ) : (
        <Sheet open={overlay && rightOverlay} onOpenChange={setRightOverlay}>
          <SheetContent
            id="app-details-sheet"
            side="right"
            showCloseButton={false}
            data-presentation="sheet"
            className="w-[min(100%,24rem)]"
            onCloseAutoFocus={returnFocus(rightOpener)}
            aria-describedby={detailsTitleId}
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Details</SheetTitle>
              <SheetDescription id={detailsTitleId}>Context for this page.</SheetDescription>
            </SheetHeader>
            <div className="flex justify-end p-2">
              <Button
                type="button"
                variant="ghost"
                className="size-11"
                aria-label="Close details"
                onClick={() => setRightOverlay(false)}
              >
                <X />
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{right}</div>
          </SheetContent>
        </Sheet>
      )}
      <nav className="app-tabbar inset-x-0 bottom-0 z-40 border-t bg-background/95" aria-label="Primary">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            to={tab.href}
            aria-current={tab.current ? 'page' : undefined}
            className={cn(
              'flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs',
              tab.current ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </Link>
        ))}
        <button
          type="button"
          className="flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 text-muted-foreground text-xs"
          aria-label="More"
          aria-expanded={leftOverlay}
          aria-controls="app-nav-sheet"
          onClick={(event) => {
            leftOpener.current = event.currentTarget;
            setLeftOverlay(true);
            setSnap(RIGHT_SNAPS[0] ?? 0.55);
          }}
        >
          <Menu />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
