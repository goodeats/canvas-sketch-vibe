import type { Meta, StoryObj } from '@storybook/react';
import { fieldRoll, thumbnail } from '../stories/fixtures';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollCard } from './roll-card';

const meta = {
  title: 'Rolls/Card',
  component: RollCard,
  parameters: { a11y: { test: 'error' } },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <div className="max-w-sm">
          <Story />
        </div>
      </StoryDataRouter>
    )
  ],
  args: {
    roll: fieldRoll,
    href: '/rolls/roll-field',
    starred: false,
    pending: false,
    thumbnailSrc: thumbnail,
    onStar: () => undefined,
    onExport: () => undefined
  }
} satisfies Meta<typeof RollCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = { globals: { theme: 'light' } };
export const ReadyDark: Story = { globals: { theme: 'dark' } };

export const Starred: Story = {
  globals: { theme: 'light' },
  args: { starred: true, roll: { ...fieldRoll, starred: true } }
};
export const StarredDark: Story = { ...Starred, globals: { theme: 'dark' } };

export const Pending: Story = { globals: { theme: 'light' }, args: { pending: true } };
export const PendingDark: Story = { ...Pending, globals: { theme: 'dark' } };

export const ThumbnailFailed: Story = {
  globals: { theme: 'light' },
  args: { thumbnailSrc: '/missing-preview.png' }
};
export const ThumbnailFailedDark: Story = { ...ThumbnailFailed, globals: { theme: 'dark' } };

export const ExportError: Story = {
  globals: { theme: 'light' },
  args: {
    exportError:
      'Cannot re-render roll roll-field at width 128: pinned engine 9.9.9 is not retained in this build.'
  }
};
export const ExportErrorDark: Story = { ...ExportError, globals: { theme: 'dark' } };
