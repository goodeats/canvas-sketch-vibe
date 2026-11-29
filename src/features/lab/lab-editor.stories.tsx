import type { LabOpen } from '@shared/rolls/lab';
import type { Meta, StoryObj } from '@storybook/react';
import { StoryDataRouter } from '../rolls/stories/story-data-router';
import { defaultTone } from './lab-draft';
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

const toneRecipe = {
  ...storyRecipe,
  layers: storyRecipe.layers.map((layer) => ({
    ...layer,
    designs: { ...layer.designs, tone: defaultTone() }
  }))
};

function openFor(engineVersion: string, withTone: boolean): LabOpen {
  if (!open.source) return open;
  return {
    ...open,
    source: { ...open.source, recipe: withTone ? toneRecipe : storyRecipe, engineVersion }
  };
}

function LabStory({
  layout,
  engineVersion = '2.0.0',
  tone = false
}: {
  layout: 'phone' | 'desktop';
  engineVersion?: string;
  tone?: boolean;
}) {
  return (
    <LabEditor
      open={openFor(engineVersion, tone)}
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

/** Engine 2.3.0 with an image layer and tone enabled: all controls are live. */
export const DesktopToneEnabled: Story = {
  args: { layout: 'desktop', engineVersion: '2.3.0', tone: true },
  globals: { theme: 'light' }
};
export const PhoneToneEnabled: Story = {
  args: { layout: 'phone', engineVersion: '2.3.0', tone: true },
  globals: { theme: 'dark' }
};

/** Older pin with an image: Tone stays visible but disabled, with the upgrade note. */
export const DesktopToneNeedsUpgrade: Story = {
  args: { layout: 'desktop', engineVersion: '2.2.0' },
  globals: { theme: 'light' }
};
export const PhoneToneNeedsUpgrade: Story = {
  args: { layout: 'phone', engineVersion: '2.2.0' },
  globals: { theme: 'dark' }
};
