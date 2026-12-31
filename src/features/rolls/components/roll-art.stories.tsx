import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { fieldRoll, nightRoll, thumbnail } from '../stories/fixtures';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollArt } from './roll-art';

const meta = {
  title: 'Rolls/Art',
  component: RollArt,
  parameters: { a11y: { test: 'error' } },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <div className="w-64">
          <div style={{ aspectRatio: '3 / 2' }}>
            <Story />
          </div>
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
    onExport: () => undefined,
    onExpand: () => undefined,
    onCopy: () => undefined
  }
} satisfies Meta<typeof RollArt>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  globals: { theme: 'light' },
  play: async ({ canvas }) => {
    const title = canvas.getByText(fieldRoll.recipe);
    await expect(title).toBeVisible();
    const time = canvas.getByRole('time');
    await expect(time).toBeVisible();
    await expect(time).toHaveAttribute('datetime', fieldRoll.createdAt);
    const expand = canvas.getByRole('button', { name: /fullscreen/ });
    const star = canvas.getByRole('button', { name: /^Star / });
    for (const action of [star, expand]) {
      await expect(action).toBeVisible();
      const rect = action.getBoundingClientRect();
      await expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
    }
    const bottom = canvas.getByRole('link').getBoundingClientRect().bottom;
    for (const element of [title, time, ...canvas.getAllByRole('button')])
      await expect(element.getBoundingClientRect().top).toBeGreaterThanOrEqual(bottom);
  }
};
export const ReadyDark: Story = { ...Ready, globals: { theme: 'dark' } };
export const Starred: Story = {
  globals: { theme: 'light' },
  args: { starred: true, roll: { ...nightRoll, starred: true } }
};
export const StarredDark: Story = { ...Starred, globals: { theme: 'dark' } };
