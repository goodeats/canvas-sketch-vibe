import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initBrowserSentry, sentryRootErrorHandlers } from '@/lib/sentry';
import App from './app';
import './styles.css';

const queryClient = new QueryClient();

async function boot() {
  await initBrowserSentry();
  ReactDOM.createRoot(document.getElementById('app')!, sentryRootErrorHandlers()).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            <App />
            <Toaster richColors position="bottom-center" />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </React.StrictMode>
  );
}

void boot();
