import { type ReactNode, useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';

function EmptyHydrateFallback() {
  return null;
}

/** Storybook has no route loader. Feed and shell hooks need a data router with id `root`. */
export function StoryDataRouter({ children }: { children: ReactNode }) {
  const [router] = useState(() =>
    createMemoryRouter([
      {
        id: 'root',
        path: '/',
        loader: () => ({ sidebarOpen: true, panelRightOpen: null, theme: 'system', pwa: false }),
        HydrateFallback: EmptyHydrateFallback,
        element: children
      }
    ])
  );
  return <RouterProvider router={router} />;
}
