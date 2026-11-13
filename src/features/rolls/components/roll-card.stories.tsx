import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { fieldRoll, thumbnail } from '../stories/fixtures';
import { RollCard } from './roll-card';

const meta = {
  title: 'Rolls/Card',
  component: RollCard,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="dark max-w-sm">
          <Story />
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
    onExport: () => undefined
  }
} satisfies Meta<typeof RollCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const Starred: Story = {
  args: { starred: true, roll: { ...fieldRoll, starred: true } }
};

export const Pending: Story = {
  args: { pending: true }
};

export const ThumbnailFailed: Story = {
  args: { thumbnailSrc: '/missing-preview.png' }
};

export const ExportError: Story = {
  args: {
    exportError:
      'Cannot re-render roll roll-field at width 128: pinned engine 9.9.9 is not retained in this build.'
  }
};
