import {
  readSidebarOpen,
  readThemeChoice,
  type ThemeChoice,
  themeBootScript,
  themeClassName
} from '@shared/theme';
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
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import '@/styles.css';
import './load-context';

type RootData = {
  theme: ThemeChoice;
  sidebarOpen: boolean;
};

export function loader({ request }: LoaderFunctionArgs) {
  const cookie = request.headers.get('cookie');
  return {
    theme: readThemeChoice(cookie),
    sidebarOpen: readSidebarOpen(cookie)
  } satisfies RootData;
}

export function meta() {
  return [{ title: 'Canvas Sketch Vibe' }];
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
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light dark" />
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
          <Outlet />
          <Toaster richColors position="bottom-center" />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
