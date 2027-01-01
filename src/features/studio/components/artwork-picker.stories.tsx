import type { Meta, StoryObj } from '@storybook/react';
import { expect } from 'storybook/test';
import { ArtworkPicker } from './artwork-picker';

const meta = {
  title: 'Studio/Artwork picker',
  component: ArtworkPicker,
  args: {
    id: 'art',
    artworks: [
      { id: 'one', recipe: 'Night grid', seed: 'dawn' },
      { id: 'two', recipe: 'Green field', seed: 'sunset' }
    ]
  },
  decorators: [
    (Story) => (
      <form aria-label="Selection" className="max-w-sm">
        <label htmlFor="art">Artwork</label>
        <Story />
      </form>
    )
  ]
} satisfies Meta<typeof ArtworkPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Search: Story = {
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox', { name: 'Artwork' });
    const form = canvas.getByRole('form') as HTMLFormElement;
    await userEvent.type(input, 'SUNSET');
    await expect(canvas.getAllByRole('radio')).toHaveLength(1);
    await userEvent.keyboard('{ArrowDown}[Space]');
    await expect(new FormData(form).getAll('rollId')).toEqual(['two']);
    await userEvent.clear(input);
    await userEvent.type(input, 'missing');
    await expect(canvas.getByText(/No matching artwork/)).toBeVisible();
    await expect(new FormData(form).getAll('rollId')).toEqual(['two']);
    await userEvent.clear(input);
    await userEvent.type(input, 'night{Enter}');
    await expect(new FormData(form).getAll('rollId')).toEqual(['one']);
  }
};
export const Featured: Story = {
  args: { optional: true, name: 'featuredRollId', defaultValue: 'two' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('radio', { name: 'None' }));
    await expect(new FormData(canvas.getByRole('form') as HTMLFormElement).getAll('featuredRollId')).toEqual([
      ''
    ]);
  }
};
export const Loading: Story = { args: { loading: true, artworks: [] } };
