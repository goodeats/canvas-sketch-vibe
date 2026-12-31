import { buildSketchDraft, type SketchListItem, type SketchType, sketchTypes } from '@shared/sketch';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { SketchBoardView } from '@/features/preview/components/sketch-board-view';

const BOARD_SKETCH_TYPES = Object.keys(sketchTypes) as SketchType[];

function boardSketch(type: SketchType, index: number): SketchListItem {
  const draft = buildSketchDraft(type, { sketchCount: index + 1 });
  const landscape = type === 'bandsTriangleField';
  const timestamp = `2026-03-0${index + 1}T12:00:00.000Z`;

  return {
    ...draft,
    id: `board-${type}`,
    name: sketchTypes[type].label,
    category: index % 2 === 0 ? 'example' : 'user',
    editorMode: type === 'layeredTriangleField' ? 'script' : draft.editorMode,
    params: landscape ? { ...draft.params, canvasWidth: 1920, canvasHeight: 1080 } : draft.params,
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

const boardSketches = BOARD_SKETCH_TYPES.map(boardSketch);

const meta = {
  title: 'Sketches/Board',
  component: SketchBoardView,
  parameters: { layout: 'centered', a11y: { test: 'error' } },
  decorators: [
    (Story) => (
      <div className="flex h-[600px] w-[min(100vw,720px)] flex-col bg-background p-2">
        <Story />
      </div>
    )
  ],
  args: {
    sketches: boardSketches,
    selectedSketchId: boardSketches[0]?.id,
    onSelectSketch: fn(),
    onOpenInFocus: fn()
  }
} satisfies Meta<typeof SketchBoardView>;

export default meta;
type Story = StoryObj<typeof meta>;

async function expectRenderedArtwork(canvasElement: HTMLElement, sketches: SketchListItem[]) {
  await waitFor(() => {
    const tiles = canvasElement.querySelectorAll('[data-sketch-board-tile]');
    expect(tiles).toHaveLength(sketches.length);
    const images = canvasElement.querySelectorAll<HTMLImageElement>('img[data-sketch-thumbnail]');
    expect(images).toHaveLength(sketches.length);
    for (const image of images) {
      expect(image.src.startsWith('data:image/png')).toBe(true);
      expect(image.complete).toBe(true);
      expect(image.naturalWidth).toBeGreaterThan(0);
    }
  });

  const tiles = Array.from(canvasElement.querySelectorAll<HTMLElement>('[data-sketch-board-tile]'));
  tiles.forEach((tile, index) => {
    const sketch = sketches[index];
    if (!sketch) throw new Error('Missing sketch fixture');
    const artwork = tile.querySelector<HTMLElement>('[data-thumbnail-status]');
    const image = tile.querySelector<HTMLImageElement>('img[data-sketch-thumbnail]');
    if (!artwork || !image) throw new Error('Missing rendered artwork');

    expect(artwork.dataset.thumbnailStatus).toBe('ready');
    expect(getComputedStyle(image).objectFit).toBe('contain');
    expect(image.naturalWidth / image.naturalHeight).toBeCloseTo(
      sketch.params.canvasWidth / sketch.params.canvasHeight,
      2
    );
    const name = within(tile).getByText(sketch.name);
    expect(name.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      artwork.getBoundingClientRect().bottom - 1
    );
  });
}

export const AllDesignTypes: Story = {
  play: async ({ canvasElement }) => {
    await expectRenderedArtwork(canvasElement, boardSketches);

    const firstTile = canvasElement.querySelector<HTMLElement>('[data-sketch-board-tile]');
    if (!firstTile) throw new Error('Missing board tile');
    const focusButton = within(firstTile).getByRole('button', { name: /in focus view/ });
    expect(getComputedStyle(focusButton).opacity).toBe('1');
  }
};

export const SelectAndFocus: Story = {
  play: async ({ args, canvasElement }) => {
    await expectRenderedArtwork(canvasElement, boardSketches);
    const firstTile = canvasElement.querySelector<HTMLElement>('[data-sketch-board-tile]');
    const firstSketch = boardSketches[0];
    if (!firstTile || !firstSketch) throw new Error('Missing board tile');

    await userEvent.click(within(firstTile).getByRole('button', { name: `Select ${firstSketch.name}` }));
    expect(args.onSelectSketch).toHaveBeenCalledWith(firstSketch.id);

    await userEvent.click(
      within(firstTile).getByRole('button', { name: `Open ${firstSketch.name} in focus view` })
    );
    expect(args.onOpenInFocus).toHaveBeenCalledWith(firstSketch.id);
  }
};

const firstBoardSketch = boardSketches[0];
if (!firstBoardSketch) {
  throw new Error('Board story needs at least one sketch');
}
const brokenSketch: SketchListItem = {
  ...firstBoardSketch,
  id: 'board-broken',
  name: 'Broken sketch',
  editorMode: 'script',
  script: 'throw new Error("Broken sketch preview");'
};

export const FallbackGradient: Story = {
  args: { sketches: [brokenSketch] },
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      const artwork = canvasElement.querySelector<HTMLElement>('[data-thumbnail-status]');
      expect(artwork?.dataset.thumbnailStatus).toBe('error');
    });
    expect(canvasElement.querySelector('img[data-sketch-thumbnail]')).toBeNull();
    const gradient = canvasElement.querySelector<HTMLElement>('[data-thumbnail-status] div[style]');
    expect(gradient?.getAttribute('style')).toContain('radial-gradient');
  }
};
