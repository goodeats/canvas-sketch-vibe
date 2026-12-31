import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { fieldRoll, thumbnail } from '../stories/fixtures';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollDetail } from './roll-detail';

const meta = {
  title: 'Rolls/Detail',
  component: RollDetail,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <div className="min-h-[640px]">
          <Story />
        </div>
      </StoryDataRouter>
    )
  ],
  args: { roll: fieldRoll, backHref: '/rolls', artSrc: thumbnail }
} satisfies Meta<typeof RollDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  globals: { theme: 'light' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Re-roll' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Share' })).toBeVisible();
    await expect(canvas.queryByRole('heading', { name: 'Share' })).toBeNull();
  }
};
export const ReadyDark: Story = { ...Ready, globals: { theme: 'dark' } };

export const Starred: Story = {
  globals: { theme: 'light' },
  args: { roll: { ...fieldRoll, starred: true } }
};
export const StarredDark: Story = { ...Starred, globals: { theme: 'dark' } };

export const Fullscreen: Story = {
  globals: { theme: 'dark' },
  args: { defaultFullscreen: true }
};
export const FullscreenLight: Story = {
  globals: { theme: 'light' },
  args: { defaultFullscreen: true }
};
