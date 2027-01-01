import { StoryDataRouter } from '@features/rolls/stories/story-data-router';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { SavedDesignsList } from './saved-designs-list';

const meta = {
  component: SavedDesignsList,
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof SavedDesignsList>;
export default meta;
export const Empty: StoryObj<typeof meta> = {
  args: { designs: [], styles: [] },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText('No saved palettes yet')).toBeVisible();
    await expect(canvas.getByText('No saved styles yet.')).toBeVisible();
    await expect(canvas.getAllByRole('link', { name: 'Lab' })[0]).toHaveAttribute('href', '/lab');
  }
};
