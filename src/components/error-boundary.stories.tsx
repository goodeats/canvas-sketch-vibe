import type { Meta, StoryObj } from '@storybook/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { GalleryErrorPage } from './error-boundary';

const meta = {
  title: 'UI/Gallery error page',
  component: GalleryErrorPage,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => <RouterProvider router={createMemoryRouter([{ id: 'root', path: '/', element: <Story /> }])} />
  ],
  args: {
    status: 404,
    title: "We can't find this page",
    body: 'The link may be broken, or the page may have moved.'
  }
} satisfies Meta<typeof GalleryErrorPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotFound: Story = { globals: { theme: 'light' } };
export const NotFoundDark: Story = { ...NotFound, globals: { theme: 'dark' } };

export const MissingRoll: Story = {
  args: {
    status: 404,
    title: 'That roll is not in the library.',
    body: 'It may have been deleted, or the link is wrong.'
  },
  globals: { theme: 'light' }
};
export const MissingRollDark: Story = { ...MissingRoll, globals: { theme: 'dark' } };

export const UnexpectedError: Story = {
  args: {
    status: undefined,
    title: 'Something went wrong',
    body: 'An unexpected error interrupted the page.'
  },
  globals: { theme: 'light' }
};
export const UnexpectedErrorDark: Story = { ...UnexpectedError, globals: { theme: 'dark' } };
