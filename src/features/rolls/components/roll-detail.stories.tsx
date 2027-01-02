import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from 'storybook/test';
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
    const share = within(canvas.getByRole('region', { name: 'Share' }));
    await expect(share.getByRole('button', { name: 'Create share link' })).toBeVisible();
    await expect(share.getByRole('button', { name: 'Share image…' })).toBeVisible();
    await expect(share.queryByRole('button', { name: 'Unpublish' })).toBeNull();
  }
};
export const ReadyDark: Story = { ...Ready, globals: { theme: 'dark' } };

export const Shared: Story = {
  globals: { theme: 'light' },
  args: {
    share: {
      slug: '9l2y9YK9vQ6O3lUNvOb5MQ',
      rollId: fieldRoll.id,
      recipe: fieldRoll.recipe,
      revision: fieldRoll.revision,
      seed: fieldRoll.seed,
      includeRecipe: false,
      createdAt: fieldRoll.createdAt,
      updatedAt: fieldRoll.createdAt,
      pngWidth: fieldRoll.pngWidth,
      canvasWidth: fieldRoll.canvasWidth,
      canvasHeight: fieldRoll.canvasHeight
    }
  },
  play: async ({ canvas }) => {
    const share = within(canvas.getByRole('region', { name: 'Share' }));
    await expect(share.getByText('https://traingles.com/s/9l2y9YK9vQ6O3lUNvOb5MQ')).toBeVisible();
    await expect(share.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    await expect(share.queryByRole('button', { name: 'Create share link' })).toBeNull();
  }
};
export const SharedDark: Story = { ...Shared, globals: { theme: 'dark' } };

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
