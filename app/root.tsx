import { APP_BRAND } from '@shared/brand';
import { triangleFaviconDataUri } from '@shared/favicon';
import { isInstallableHost } from '@shared/pwa/install-host';
import { pwaThemeColors } from '@shared/pwa/theme-colors';
import {
  readPanelRightOpen,
  readSidebarOpen,
  readThemeChoice,
  type ThemeChoice,
  themeBootScript,
  themeClassName
} from '@shared/theme';
import { HotkeysProvider } from '@tanstack/react-hotkeys';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import {
  Links,
  type LoaderFunctionArgs,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData
} from 'react-router';
import { GeneralErrorBoundary } from '@/components/error-boundary';
import { PostHogPageviewAttribution } from '@/components/posthog-pageview-attribution';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { appHotkeys } from '@/features/lab/lab-hotkeys';
import { pageMeta } from '@/lib/page-meta';
import { RegisterPwa } from '@/pwa/register-pwa';
import '@/styles.css';
import './load-context';

export type RootData = {
  authEnabled: boolean;
  theme: ThemeChoice;
  sidebarOpen: boolean;
  panelRightOpen: boolean | null;
  pwa: boolean;
  faviconHref: string;
  currentUser: {
    id: string;
    username: string;
    name: string | null;
    email: string | null;
  } | null;
};

export function loader({ request, context }: LoaderFunctionArgs) {
  const cookie = request.headers.get('cookie');
  return {
    theme: readThemeChoice(cookie),
    sidebarOpen: readSidebarOpen(cookie),
    panelRightOpen: readPanelRightOpen(cookie),
    pwa: isInstallableHost(new URL(request.url).hostname),
    faviconHref: triangleFaviconDataUri(),
    authEnabled: Boolean(context.auth),
    currentUser: context.currentUser ?? null
  } satisfies RootData;
}

export function meta() {
  return pageMeta();
}

/**
 * A generated icon per document load. Loader data can refresh on client-side
 * navigation, so keep the first href for the lifetime of this layout.
 */
function GeneratedFavicon({ href }: { href: string }) {
  const [documentHref] = useState(href);
  return <link rel="icon" type="image/svg+xml" href={documentHref} />;
}

export function Layout({ children }: { children: ReactNode }) {
  const data = useRouteLoaderData('root') as RootData | undefined;
  const theme = data?.theme ?? 'system';

  return (
    <html lang="en" className={themeClassName(theme)} data-theme={theme} suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static boot script, no user input, first head child */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content={pwaThemeColors.light} />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content={pwaThemeColors.dark} />
        {data?.faviconHref ? <GeneratedFavicon href={data.faviconHref} /> : null}
        {data?.pwa ? (
          <>
            <link rel="manifest" href="/manifest.webmanifest" />
            <meta name="mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
            <meta name="apple-mobile-web-app-title" content={APP_BRAND} />
            <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
          </>
        ) : null}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const data = useRouteLoaderData('root') as RootData | undefined;
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={data?.theme ?? 'system'}>
        <TooltipProvider>
          <HotkeysProvider appHotkeys={appHotkeys}>
            <PostHogPageviewAttribution />
            <Outlet />
            <RegisterPwa enabled={data?.pwa ?? false} />
            <Toaster
              richColors
              position="bottom-right"
              offset="calc(var(--app-tabbar, 0px) + 1rem)"
              mobileOffset={{
                bottom: 'calc(var(--app-tabbar, 0px) + 1rem)'
              }}
            />
          </HotkeysProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
