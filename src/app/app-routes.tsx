import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { RootErrorBoundary, RootLayout } from '@/routes/root';
import { IndexRoute } from '@/routes/_index';
import { NewSketchRoute } from '@/routes/new';
import { SketchDetailRoute } from '@/routes/sketches.$sketchId';
import { PromptsIndexRoute } from '@/routes/prompts._index';
import { PromptDetailRoute } from '@/routes/prompts.$promptId';
import { TemplatesIndexRoute } from '@/routes/templates._index';
import { TemplateDetailRoute } from '@/routes/templates.$templateId';
import { generateLoader } from '@/routes/generate';
import { SplatErrorBoundary, SplatRoute, splatLoader } from '@/routes/$';

/**
 * Data-router config (createBrowserRouter).
 *
 * Route UI currently lives in src/pages/; modules under src/routes/ are thin
 * Epic-shaped wrappers (stepping stone toward fuller route modules / framework mode).
 * Filenames are Epic-ish for humans only — the path strings below own the URL tree.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    Component: RootLayout,
    ErrorBoundary: RootErrorBoundary,
    children: [
      { index: true, Component: IndexRoute },
      { path: 'new', Component: NewSketchRoute },
      { path: 'sketches/:sketchId', Component: SketchDetailRoute },
      { path: 'prompts', Component: PromptsIndexRoute },
      { path: 'prompts/:promptId', Component: PromptDetailRoute },
      { path: 'templates', Component: TemplatesIndexRoute },
      { path: 'templates/:templateId', Component: TemplateDetailRoute },
      { path: 'generate', loader: generateLoader },
      {
        path: '*',
        loader: splatLoader,
        Component: SplatRoute,
        ErrorBoundary: SplatErrorBoundary,
      },
    ],
  },
]);

export function AppRoutes() {
  return <RouterProvider router={router} />;
}
