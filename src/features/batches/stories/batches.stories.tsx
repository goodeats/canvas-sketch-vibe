import { thumbnail } from '@features/rolls/stories/fixtures';
import type { BatchRoll } from '@shared/rolls/batches';
import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router';
import { expect, within } from 'storybook/test';
import { BulkBar, DiffBadge, Tile, Toolbar } from '../components/controls';
import { EmptyBatches, NewBatch } from '../components/new-batch';
export default { title: 'Library/Batches' } satisfies Meta;
const roll: BatchRoll = {
  id: 'example',
  starred: false,
  seed: 'morning',
  canvasWidth: 320,
  canvasHeight: 320,
  triageStatus: 'unreviewed',
  paramDiff: [
    { path: 'layers.0.size.max', value: 40, base: 20 },
    { path: 'canvas.width', base: 240, value: 320 }
  ]
};
export const Variation: StoryObj = {
  render: () => (
    <div className="w-40">
      <Tile thumbnailSrc={thumbnail} onSelect={() => {}} width={160} active roll={roll} varied />
    </div>
  )
};
export const Changes: StoryObj = { render: () => <DiffBadge roll={roll} varied /> };
export const Filters: StoryObj = {
  render: () => (
    <Toolbar rolls={[roll]} density="compact" filter="unreviewed" onFilter={() => {}} onDensity={() => {}} />
  )
};
export const BulkActions: StoryObj = { render: () => <BulkBar onBulk={() => {}} /> };

export const Empty: StoryObj = {
  render: () => (
    <MemoryRouter>
      <NewBatch aiAvailable={false} recent={[]} />
      <EmptyBatches />
    </MemoryRouter>
  ),
  play: async ({ canvas, userEvent, canvasElement }) => {
    await expect(canvas.getByText(/several variations.*keep or reject/i)).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'New batch' }));
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));
    await expect(dialog.getByRole('status')).toHaveTextContent('Save a roll first');
    await expect(dialog.getByRole('button', { name: 'Run batch' })).toBeDisabled();
  }
};

export const FromRoll: StoryObj = {
  render: () => (
    <MemoryRouter>
      <NewBatch aiAvailable recent={[{ id: 'example', recipe: 'Night grid' }]} />
    </MemoryRouter>
  ),
  play: async ({ canvas, userEvent, canvasElement }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'New batch' }));
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole('dialog'));
    await expect(dialog.getByRole('button', { name: 'Run batch' })).toBeDisabled();
    await userEvent.click(dialog.getByRole('button', { name: 'From roll' }));
    await expect(dialog.getByRole('button', { name: 'Night grid · recent roll 1' })).toHaveTextContent(
      'Night grid · recent roll 1'
    );
    await expect(dialog.getByRole('button', { name: 'Run batch' })).toBeEnabled();
    await expect(dialog.getByRole('combobox', { name: 'Variation' })).toBeDisabled();
    await userEvent.type(dialog.getByRole('textbox'), 'Dusk');
    // seedsOnly remounts the select via key, so re-query the live control.
    await expect(dialog.getByRole('combobox', { name: 'Variation' })).toBeEnabled();
  }
};
