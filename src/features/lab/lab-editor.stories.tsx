import type { LabOpen } from '@shared/rolls/lab';
import type { Meta, StoryObj } from '@storybook/react';
import { StoryDataRouter } from '../rolls/stories/story-data-router';
import { LabEditor } from './lab-editor';

const storyRecipe = {
  schemaVersion: 1,
  name: 'story-lab',
  canvas: { width: 320, height: 200, background: '#102a43' },
  layers: [
    {
      name: 'field',
      opacity: 1,
      blend: 'normal',
      designs: {
        layout: { style: 'grid', rows: 3, columns: 4 },
        size: { min: 18, max: 28, format: 'percent', basis: 'canvas-width' },
        palette: ['#f7d488', '#e07a5f', '#3d405b'],
        fill: { basis: 'pixel' },
        stroke: { basis: 'defined', color: '#f4f1de' },
        line: { width: 2, format: 'pixel', basis: 'size' },
        image: {
          source: {
            type: 'data-uri',
            // 2×2 PNG from fixtures/recipes/v1/tone-darken-quadrant.json.
            uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAGUlEQVR4AQXBAQ0AAAzDIJbcv+UeRNJNwgM+/wYAjSzeDQAAAABJRU5ErkJggg=='
          },
          fit: 'fill'
        }
      }
    }
  ]
};

const open: LabOpen = {
  presets: [
    { name: 'grid-minimal', description: null },
    { name: 'green-field', description: 'A field of triangles' }
  ],
  recipes: [{ id: 'recipe-1', name: 'field-notes', revision: 1, updatedAt: '2026-11-01T00:00:00.000Z' }],
  error: null,
  source: {
    kind: 'roll',
    recipe: storyRecipe,
    seed: 'storylab',
    engineVersion: '2.0.0',
    parentRollId: 'roll-story',
    name: 'story-lab'
  }
};

function LabStory({ layout }: { layout: 'phone' | 'desktop' }) {
  return (
    <LabEditor
      open={open}
      staging={false}
      layout={layout}
      panel={layout === 'phone' ? 'flow' : 'dock'}
      className={layout === 'phone' ? 'min-h-[844px] w-[390px]' : 'min-h-[900px]'}
    />
  );
}

const meta = {
  title: 'Lab/Canvas',
  component: LabStory,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof LabStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesktopLight: Story = { args: { layout: 'desktop' }, globals: { theme: 'light' } };
export const DesktopDark: Story = { args: { layout: 'desktop' }, globals: { theme: 'dark' } };
export const PhoneLight: Story = { args: { layout: 'phone' }, globals: { theme: 'light' } };
export const PhoneDark: Story = { args: { layout: 'phone' }, globals: { theme: 'dark' } };
