import type { Decorator } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';

/** Generation page uses react-router Link for back navigation. */
export const imageGenerationDecorator: Decorator = (Story) => (
  <MemoryRouter>
    <Story />
  </MemoryRouter>
);
