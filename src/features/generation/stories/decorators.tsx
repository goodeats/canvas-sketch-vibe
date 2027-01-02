import type { Decorator } from '@storybook/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom';
import { fn } from 'storybook/test';
import { readIntent } from '@/lib/intent-form';
import { generationQueryKeys } from '../api/query-keys';
import { mockGenerationCreditsAvailable, mockGenerationPreviewUrl, savedPrompt } from './fixtures';

export const imageGenerationDecorator: Decorator = (Story) => (
  <MemoryRouter>
    <Story />
  </MemoryRouter>
);
export const submittedIntent = fn();
export const libraryDecorator: Decorator = (Story) => {
  const [client] = useState(() => {
    const cache = new QueryClient();
    cache.setQueryData(generationQueryKeys.library(), { items: [savedPrompt] });
    cache.setQueryData(generationQueryKeys.credits(), mockGenerationCreditsAvailable);
    return cache;
  });
  const [router] = useState(() =>
    createMemoryRouter(
      [
        {
          id: 'root',
          path: '/',
          loader: () => ({ sidebarOpen: true, panelRightOpen: null }),
          HydrateFallback: () => null,
          children: [
            {
              path: '*',
              element: <Story />,
              action: async ({ request }) => {
                submittedIntent(await readIntent(request));
                return { ok: true };
              }
            }
          ]
        }
      ],
      {
        initialEntries: ['/prompts']
      }
    )
  );
  return (
    <QueryClientProvider client={client}>
      <div
        onErrorCapture={({ target }) => {
          if (target instanceof HTMLImageElement && target.src.includes('/api/generation/library/assets/'))
            target.src = mockGenerationPreviewUrl;
        }}
      >
        <RouterProvider router={router} />
      </div>
    </QueryClientProvider>
  );
};
