import { thumbnail } from '@features/rolls/stories/fixtures';
import type { BatchRoll } from '@shared/rolls/batches';
import type { Meta, StoryObj } from '@storybook/react';
import { BulkBar, DiffBadge, Tile, Toolbar } from '../components/controls';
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
