import { PANEL_COOKIE_MAX_AGE_SECONDS, PANEL_RIGHT_COOKIE } from '@shared/theme';
import { Menu, X } from 'lucide-react';
import {
  type CSSProperties,
  createContext,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { AppHeader } from '@/components/layout/app-header';
import { IconButton } from '@/components/ui/icon-button';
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

/** A page (the Lab composer) asks AppPanels to reveal the right controls edge. */
export const APP_PANELS_OPEN_DETAILS_EVENT = 'app-panels:open-details';

type AppHeaderPortalContextValue = {
  titleEl: HTMLElement | null;
  actionsEl: HTMLElement | null;
};

const AppHeaderPortalContext = createContext<AppHeaderPortalContextValue>({
  titleEl: null,
  actionsEl: null
});

/** Portal a route title into the unified AppPanels header row. */
export function AppHeaderTitle({ children }: { children: ReactNode }) {
  const { titleEl } = useContext(AppHeaderPortalContext);
  if (!titleEl) return null;
  return createPortal(children, titleEl);
}

/** Portal route actions into the unified AppPanels header row. */
export function AppHeaderActions({ children }: { children: ReactNode }) {
  const { actionsEl } = useContext(AppHeaderPortalContext);
  if (!actionsEl) return null;
  return createPortal(children, actionsEl);
}

const AppPanelsPhoneContext = createContext(false);

/** True below 768px (or when a story pins the phone layout), including inside sheets. */
export function useAppPanelsPhoneLayout() {
  return useContext(AppPanelsPhoneContext);
}

export const WideControlsContext = createContext(false);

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

/** On phones the visual viewport shrinks when the keyboard opens; `dvh` does not follow it. */
function useVisualViewport() {
  const [viewport, setViewport] = useState({
    height: null as number | null,
    offsetTop: 0,
    keyboardOpen: false
  });

  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const update = () => {
      setViewport({
        height: visual.height,
        offsetTop: visual.offsetTop,
        keyboardOpen: window.innerHeight - visual.height > 120
      });
    };
    update();
    visual.addEventListener('resize', update);
    visual.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      visual.removeEventListener('resize', update);
      visual.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return viewport;
}

function isTextEntry(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

function useTextEntryFocus(): [boolean, (focused: boolean) => void] {
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    function onFocusIn() {
      setFocused(isTextEntry(document.activeElement));
    }
    function onFocusOut(event: FocusEvent) {
      setFocused(isTextEntry(event.relatedTarget));
    }
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  return [focused, setFocused];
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

function focusSheet(event: Event) {
  // Start inside the sheet without opening the close button's tooltip.
  if (event.target instanceof HTMLElement) {
    event.preventDefault();
    event.target.focus();
  }
}

function writeRightCookie(open: boolean) {
  // biome-ignore lint/suspicious/noDocumentCookie: same document.cookie write as sidebar_state, which the root loader reads
  document.cookie = `${PANEL_RIGHT_COOKIE}=${open}; path=/; max-age=${PANEL_COOKIE_MAX_AGE_SECONDS}`;
}

/** Right-edge chrome name: Lab uses controls; library detail keeps details. */
export type AppPanelsRightEdge = 'details' | 'controls';

export function AppPanels({
  left,
  right,
  children,
  tabs,
  brand,
  headerTitle,
  headerActions,
  defaultLeftOpen = true,
  defaultRightOpen = false,
  rightEdge = 'details',
  layout = 'auto',
  className
}: {
  left: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  tabs: AppPanelTab[];
  brand?: ReactNode;
  headerTitle?: ReactNode;
  headerActions?: ReactNode;
  defaultLeftOpen?: boolean;
  defaultRightOpen?: boolean;
  /** Accessible + phone label stem for the controls edge (PAT-352). */
  rightEdge?: AppPanelsRightEdge;
  /** Stories pin a width. Production follows the viewport. */
  layout?: AppPanelsLayout;
  className?: string;
}) {
  const wideViewport = useMediaQuery('(min-width: 1280px)');
  const wideControls = wideViewport && layout !== 'phone' && rightEdge === 'controls' && right != null;
  const [navOverride, setNavOverride] = useState<boolean>();
  return (
    <SidebarProvider
      open={navOverride ?? (wideControls ? false : defaultLeftOpen)}
      onOpenChange={setNavOverride}
      keyboardShortcut={false}
      data-layout={layout}
      className={cn('app-panels max-w-full bg-background', className)}
      style={{ '--sidebar-width-icon': '4.75rem' } as CSSProperties}
    >
      <WideControlsContext.Provider value={wideControls}>
        <AppPanelsFrame
          left={left}
          right={right}
          tabs={tabs}
          brand={brand}
          headerTitle={headerTitle}
          headerActions={headerActions}
          defaultRightOpen={defaultRightOpen}
          rightEdge={rightEdge}
          layout={layout}
        >
          {children}
        </AppPanelsFrame>
      </WideControlsContext.Provider>
    </SidebarProvider>
  );
}

function AppPanelsFrame({
  left,
  right,
  children,
  tabs,
  brand,
  headerTitle,
  headerActions,
  defaultRightOpen,
  rightEdge,
  layout
}: {
  left: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  tabs: AppPanelTab[];
  brand?: ReactNode;
  headerTitle?: ReactNode;
  headerActions?: ReactNode;
  defaultRightOpen: boolean;
  rightEdge: AppPanelsRightEdge;
  layout: AppPanelsLayout;
}) {
  const { open: leftOpen, setOpen: setLeftOpen } = useSidebar();
  const location = useLocation();
  const hasRight = right != null;
  const [rightOpen, setRightOpen] = useState(defaultRightOpen);
  const [titleEl, setTitleEl] = useState<HTMLElement | null>(null);
  const [actionsEl, setActionsEl] = useState<HTMLElement | null>(null);
  const [leftOverlay, setLeftOverlay] = useState(false);
  const [rightOverlay, setRightOverlay] = useState(false);
  const leftOpener = useRef<HTMLElement | null>(null);
  const rightOpener = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const lastLocationKey = useRef(location.key);
  const [ready, setReady] = useState(false);
  const navTitleId = useId();
  const detailsTitleId = useId();
  const wideControls = useContext(WideControlsContext);
  const belowLg = useMediaQuery('(max-width: 1023px)');
  const belowMd = useMediaQuery('(max-width: 767px)');
  const viewport = useVisualViewport();
  const [textEntryFocused, setTextEntryFocused] = useTextEntryFocus();
  const overlay = layout === 'phone' ? true : layout === 'desktop' ? false : belowLg;
  const phone = layout === 'phone' ? true : layout === 'desktop' ? false : belowMd;
  const tabbar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = tabbar.current;
    if (!bar || layout !== 'auto') return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      const height = bar.getBoundingClientRect().height;
      if (height) root.style.setProperty('--app-tabbar', `${height}px`);
      else root.style.removeProperty('--app-tabbar');

      // Tab can move focus from a text field while the keyboard still hides the bar.
      const focused = document.activeElement;
      if (
        height &&
        focused instanceof HTMLElement &&
        focused.closest('#rolls-content') &&
        focused.matches(':focus-visible') &&
        focused.getBoundingClientRect().bottom > bar.getBoundingClientRect().top
      ) {
        focused.scrollIntoView({ block: 'nearest' });
      }
    });
    observer.observe(bar, { box: 'border-box' });
    return () => {
      observer.disconnect();
      root.style.removeProperty('--app-tabbar');
    };
  }, [layout]);

  const hideTabbar = textEntryFocused || viewport.keyboardOpen;
  const headerPortals = { titleEl, actionsEl };

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    // The same page can temporarily hide its controls, so keep the dock preference.
    if (!hasRight) {
      setRightOverlay(false);
    }
  }, [hasRight]);

  useEffect(() => {
    if (!overlay) {
      setLeftOverlay(false);
      setRightOverlay(false);
    }
  }, [overlay]);

  // A mobile nav is a modal overlay; leaving it open would cover the next page.
  useEffect(() => {
    if (lastLocationKey.current === location.key) return;
    lastLocationKey.current = location.key;
    setLeftOverlay(false);
    setTextEntryFocused(false);
  }, [location.key, setTextEntryFocused]);

  // The keyboard shrinks the visual viewport without scrolling the field; keep it in view.
  useEffect(() => {
    if (!rightOverlay || viewport.height === null) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && panelRef.current?.contains(active)) {
      active.scrollIntoView({ block: 'nearest' });
    }
  }, [rightOverlay, viewport.height]);

  function toggleLeft(opener: HTMLElement) {
    leftOpener.current = opener;
    if (overlay) {
      setLeftOverlay((open) => !open);
      return;
    }
    setLeftOpen(!leftOpen);
  }

  function toggleRight(opener: HTMLElement) {
    if (!hasRight) return;
    rightOpener.current = opener;
    if (overlay) {
      setRightOverlay((open) => !open);
      return;
    }
    setRightOpen((open) => {
      const next = !open;
      writeRightCookie(next);
      return next;
    });
  }

  // The Lab composer asks for the controls before focusing a field inside them.
  useEffect(() => {
    function onOpenDetails() {
      if (!hasRight) return;
      if (overlay) {
        setRightOverlay(true);
        return;
      }
      setRightOpen((open) => {
        if (open) return open;
        writeRightCookie(true);
        return true;
      });
    }
    window.addEventListener(APP_PANELS_OPEN_DETAILS_EVENT, onOpenDetails);
    return () => window.removeEventListener(APP_PANELS_OPEN_DETAILS_EVENT, onOpenDetails);
  }, [hasRight, overlay]);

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
  const rightTitle = rightEdge === 'controls' ? 'Controls' : 'Details';
  const rightPhoneLabel = rightTitle;
  const rightLabel = rightExpanded ? `Close ${rightEdge}` : `Open ${rightEdge}`;
  const closeRightLabel = `Close ${rightEdge}`;
  const closeLeftSwipe = useSwipeClose('x', () => setLeftOverlay(false));
  const showDockedRight = hasRight && !overlay && rightOpen;

  return (
    <AppPanelsPhoneContext.Provider value={phone}>
      <AppHeaderPortalContext.Provider value={headerPortals}>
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
          <AppHeader
            ready={ready}
            brand={brand}
            title={headerTitle}
            actions={headerActions}
            titleRef={setTitleEl}
            actionsRef={setActionsEl}
            leftLabel={leftLabel}
            leftExpanded={leftExpanded}
            leftControls={overlay ? 'app-nav-sheet' : 'app-nav-docked'}
            onToggleLeft={toggleLeft}
            hasRight={hasRight}
            rightLabel={rightLabel}
            rightPhoneLabel={rightPhoneLabel}
            rightExpanded={rightExpanded}
            rightControls={
              hasRight
                ? phone
                  ? 'app-details-panel'
                  : overlay
                    ? 'app-details-sheet'
                    : rightOpen
                      ? 'app-details-docked'
                      : undefined
                : undefined
            }
            onToggleRight={toggleRight}
          />
          <div id="rolls-content" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col outline-none">
            {children}
          </div>
        </div>
        {showDockedRight ? (
          <aside
            id="app-details-docked"
            aria-label={rightTitle}
            data-panel="right"
            data-state="expanded"
            data-collapsible=""
            className={cn(
              'app-docked sticky top-0 h-svh shrink-0 p-2',
              wideControls ? 'w-[37.75rem]' : 'w-[23.5rem]'
            )}
          >
            <div
              className={cn(
                'app-panel-card flex h-full min-h-0 flex-col border border-hairline bg-surface-raised',
                // Lab pins its own header/save bar; the inspector body owns scroll (PAT-455).
                rightEdge === 'controls' ? 'overflow-hidden' : 'overflow-y-auto'
              )}
            >
              {right}
            </div>
          </aside>
        ) : null}
        <Sheet open={overlay && leftOverlay} onOpenChange={setLeftOverlay}>
          <SheetContent
            id="app-nav-sheet"
            side="left"
            showCloseButton={false}
            data-presentation="sheet"
            className="w-[min(100%,20rem)] gap-0 bg-sidebar p-0 text-sidebar-foreground"
            onOpenAutoFocus={focusSheet}
            onCloseAutoFocus={returnFocus(leftOpener)}
            {...closeLeftSwipe}
            aria-describedby={navTitleId}
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
              <SheetDescription id={navTitleId}>Pages, theme, and sign out.</SheetDescription>
            </SheetHeader>
            <div className="flex justify-end p-2">
              <IconButton
                type="button"
                variant="ghost"
                className="size-11"
                label="Close navigation"
                onClick={() => setLeftOverlay(false)}
              >
                <X />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom,0px)]">{left}</div>
          </SheetContent>
        </Sheet>
        {hasRight && phone ? (
          <Sheet open={rightOverlay} onOpenChange={setRightOverlay}>
            <SheetContent
              ref={panelRef}
              id="app-details-panel"
              side="right"
              showCloseButton={false}
              data-presentation="fullscreen"
              className="inset-x-0 inset-y-auto w-full gap-0 border-0 p-0 data-[side=right]:inset-y-auto data-[side=right]:h-auto data-[side=right]:w-full data-[side=right]:max-w-none data-[side=right]:border-l-0 data-[side=right]:sm:max-w-none"
              style={
                viewport.height
                  ? { height: `${viewport.height}px`, top: `${viewport.offsetTop}px` }
                  : { height: '100dvh' }
              }
              onOpenAutoFocus={focusSheet}
              onCloseAutoFocus={returnFocus(rightOpener)}
              aria-describedby={detailsTitleId}
            >
              <div className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top,0px)]">
                <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-2">
                  <SheetTitle className="px-2">{rightTitle}</SheetTitle>
                  <IconButton
                    type="button"
                    variant="ghost"
                    className="size-11"
                    label={closeRightLabel}
                    onClick={() => setRightOverlay(false)}
                  >
                    <X />
                  </IconButton>
                </div>
                <p id={detailsTitleId} className="sr-only">
                  Context for this page.
                </p>
                <div
                  className={cn(
                    'min-h-0 flex-1 overscroll-contain',
                    rightEdge === 'controls'
                      ? // Lab owns scroll inside .lab-inspector-body so the save bar can pin (PAT-455).
                        'overflow-hidden'
                      : 'overflow-y-auto pb-[env(safe-area-inset-bottom,0px)]'
                  )}
                >
                  {right}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        ) : null}
        {hasRight && !phone ? (
          <Sheet open={overlay && rightOverlay} onOpenChange={setRightOverlay}>
            <SheetContent
              id="app-details-sheet"
              side="right"
              showCloseButton={false}
              data-presentation="sheet"
              className="w-[min(100%,24rem)]"
              onOpenAutoFocus={focusSheet}
              onCloseAutoFocus={returnFocus(rightOpener)}
              aria-describedby={detailsTitleId}
            >
              <SheetHeader className="sr-only">
                <SheetTitle>{rightTitle}</SheetTitle>
                <SheetDescription id={detailsTitleId}>Context for this page.</SheetDescription>
              </SheetHeader>
              <div className="flex justify-end p-2">
                <IconButton
                  type="button"
                  variant="ghost"
                  className="size-11"
                  label={closeRightLabel}
                  onClick={() => setRightOverlay(false)}
                >
                  <X />
                </IconButton>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">{right}</div>
            </SheetContent>
          </Sheet>
        ) : null}
        <nav
          ref={tabbar}
          className="app-tabbar inset-x-0 bottom-0 z-40 border-t border-hairline bg-surface-raised/95"
          aria-label="Primary"
          data-keyboard-open={hideTabbar ? 'true' : 'false'}
        >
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
            }}
          >
            <Menu />
            <span>More</span>
          </button>
        </nav>
      </AppHeaderPortalContext.Provider>
    </AppPanelsPhoneContext.Provider>
  );
}
