import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router';
import { fieldRoll, nightRoll, thumbnail } from '../stories/fixtures';
import { RollArt } from './roll-art';

const meta = {
  title: 'Rolls/Art',
  component: RollArt,
  parameters: { a11y: { test: 'error' } },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="w-64">
          <div style={{ aspectRatio: '3 / 2' }}>
            <Story />
          </div>
        </div>
      </MemoryRouter>
    )
  ],
  args: {
    roll: fieldRoll,
    href: '/rolls/roll-field',
    starred: false,
    pending: false,
    thumbnailSrc: thumbnail,
    onStar: () => undefined,
    onExport: () => undefined,
    onCopy: () => undefined
  }
} satisfies Meta<typeof RollArt>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = { globals: { theme: 'light' } };
export const ReadyDark: Story = { globals: { theme: 'dark' } };
export const Starred: Story = {
  globals: { theme: 'light' },
  args: { starred: true, roll: { ...nightRoll, starred: true } }
};
export const StarredDark: Story = { ...Starred, globals: { theme: 'dark' } };
