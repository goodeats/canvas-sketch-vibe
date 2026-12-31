import type { LabOpen } from '@shared/rolls/lab';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { BLEND_HELP_TEXT } from '@/lib/layer-copy';
import { SEED_PREVIEW_NOTE } from '@/lib/seed-copy';
import layeredStroke from '../../../packages/triangle-core/fixtures/recipes/v1/layered-stroke.json';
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

function openFor(engineVersion: string, withTone: boolean, inspector: boolean): LabOpen {
  if (!open.source) return open;
  const base = inspector ? layeredStroke : storyRecipe;
  return {
    ...open,
    source: { ...open.source, recipe: withTone ? toneRecipe : base, engineVersion }
  };
}

function LabStory({
  layout,
  engineVersion = '2.0.0',
  tone = false,
  inspector = false
}: {
  layout: 'phone' | 'desktop' | 'auto';
  engineVersion?: string;
  tone?: boolean;
  inspector?: boolean;
}) {
  const className =
    layout === 'phone' ? 'min-h-[844px] w-[390px]' : layout === 'auto' ? 'min-h-[1180px]' : 'min-h-[900px]';
  return (
    <LabEditor
      open={openFor(engineVersion, tone, inspector)}
      staging={false}
      layout={layout}
      panel={layout === 'phone' ? 'flow' : 'dock'}
      className={className}
    />
  );
}

async function expectActionLabels(canvasElement: HTMLElement) {
  const body = within(canvasElement.ownerDocument.body);
  const openControls = body.queryByRole('button', { name: 'Open controls' });
  if (openControls?.getClientRects().length) await userEvent.click(openControls);

  let controls: HTMLElement | undefined;
  await waitFor(() => {
    controls = [...canvasElement.ownerDocument.querySelectorAll<HTMLElement>('.lab-controls')].find(
      (element) => element.getClientRects().length > 0
    );
    expect(controls).toBeTruthy();
  });
  const panel = within(controls as HTMLElement);
  const rollName = panel.getByRole('textbox', { name: 'Roll name' });
  await waitFor(() => expect(rollName).toBeVisible());
  await expect(rollName).toHaveValue('story-lab');
  for (const [name, label] of [
    ['Save roll', 'Save roll'],
    ['Save & re-roll', 'Save & re-roll'],
    ['Export', 'Export']
  ]) {
    const button = panel.getByRole('button', { name });
    const visibleLabel = [...button.querySelectorAll('.lab-inspector-action-label')].find(
      (element) => element.textContent === label
    );
    await waitFor(() => expect(visibleLabel).toBeVisible());
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }

  await userEvent.click(panel.getByRole('tab', { name: /^Piece\b/ }));
  for (const [name, label] of [
    ['New seed', 'New seed'],
    ['Copy seed', 'Copy seed']
  ]) {
    const button = panel.getByRole('button', { name });
    const visibleLabel = [...button.querySelectorAll('.lab-inspector-action-label')].find(
      (element) => element.textContent === label
    );
    await waitFor(() => expect(visibleLabel).toBeVisible());
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }
  await waitFor(() => expect(panel.getByText(SEED_PREVIEW_NOTE)).toBeVisible());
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

export const DesktopLight: Story = {
  args: { layout: 'desktop' },
  globals: { theme: 'light' },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};
export const DesktopDark: Story = {
  args: { layout: 'desktop' },
  globals: { theme: 'dark' },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};
export const IpadLight: Story = {
  args: { layout: 'auto' },
  globals: { theme: 'light' },
  parameters: { viewport: { defaultViewport: 'tablet' } },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};
export const IpadDark: Story = {
  args: { layout: 'auto' },
  globals: { theme: 'dark' },
  parameters: { viewport: { defaultViewport: 'tablet' } },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};
export const PhoneLight: Story = {
  args: { layout: 'phone' },
  globals: { theme: 'light' },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};
export const PhoneDark: Story = {
  args: { layout: 'phone' },
  globals: { theme: 'dark' },
  play: async ({ canvasElement }) => expectActionLabels(canvasElement)
};

export const DesktopInspector: Story = {
  args: { layout: 'desktop', inspector: true },
  globals: { theme: 'light' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const inspector = within(canvas.getByRole('region', { name: 'Selected layer inspector' }));
    await expect(inspector.getByRole('heading', { name: 'fill' })).toBeInTheDocument();
    await userEvent.click(inspector.getByText('Frame', { selector: 'summary > span' }));
    await userEvent.selectOptions(inspector.getByLabelText('Frame', { selector: 'select' }), 'custom');
    const x = inspector.getByLabelText('Frame x').getBoundingClientRect();
    const y = inspector.getByLabelText('Frame y').getBoundingClientRect();
    await expect(x.top).toBe(y.top);
    await expect(x.left).toBeLessThan(y.left);
  }
};

export const PhoneInspector: Story = {
  args: { layout: 'phone', inspector: true },
  globals: { theme: 'dark' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /^stroke / }));
    const inspector = within(canvas.getByRole('region', { name: 'Selected layer inspector' }));
    await expect(inspector.getByRole('heading', { name: 'stroke' })).toBeInTheDocument();
    await expect(inspector.getByLabelText('Opacity').getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44
    );
  }
};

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

/** Undo/Redo header buttons: disabled until an edit, then enabled with shortcut hints. */
export const DesktopHistoryControls: Story = {
  args: { layout: 'desktop', inspector: true },
  globals: { theme: 'light' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const undo = canvas.getByRole('button', { name: 'Undo' });
    const redo = canvas.getByRole('button', { name: 'Redo' });
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await expect(undo.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    await expect(redo.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);

    const body = within(canvasElement.ownerDocument.body);
    const inspector = within(canvas.getByRole('region', { name: 'Selected layer inspector' }));
    await userEvent.click(inspector.getByLabelText('Opacity'));
    const opacityInput = await body.findByLabelText('Opacity value');
    await expect(opacityInput).toHaveFocus();
    await userEvent.clear(opacityInput);
    await userEvent.type(opacityInput, '0.5');
    await expect(opacityInput).toHaveValue('0.5');
    await expect(undo).toBeEnabled();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.hover(undo);
    await expect(await body.findByText(/Undo/i)).toBeInTheDocument();
  }
};

export const DesktopLayerOpacityAndBlend: Story = {
  args: { layout: 'desktop', inspector: true },
  globals: { theme: 'light' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const inspector = within(canvas.getByRole('region', { name: 'Selected layer inspector' }));

    const trigger = inspector.getByLabelText('Opacity');
    await userEvent.click(trigger);
    const dialog = await body.findByRole('dialog');
    const input = within(dialog).getByLabelText('Opacity value');
    await expect(input).toHaveFocus();

    await userEvent.keyboard('0.3');
    await expect(input).toHaveValue('0.3');
    await expect(trigger).toHaveTextContent('0.3');
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument();

    const slider = within(dialog).getByRole('slider', { name: 'Opacity slider' });
    fireEvent.change(slider, { target: { value: '0.45' } });
    await expect(trigger).toHaveTextContent('0.45');
    await expect(input).toHaveValue('0.45');

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('dialog')).not.toBeInTheDocument());

    const blendSelect = inspector.getByLabelText('Blend');
    await expect(within(blendSelect).getByRole('option', { name: 'Default' })).toBeInTheDocument();
    await expect(within(blendSelect).getByRole('option', { name: 'Normal' })).toBeInTheDocument();
    await expect(within(blendSelect).getByRole('option', { name: 'Multiply' })).toBeInTheDocument();
    await expect(within(blendSelect).getByRole('option', { name: 'Screen' })).toBeInTheDocument();

    const blendHelp = inspector.getByRole('button', { name: 'About blend' });
    blendHelp.focus();
    await expect(await body.findByRole('tooltip')).toHaveTextContent(BLEND_HELP_TEXT);
    await userEvent.click(blendHelp);
    await expect(inspector.getByRole('button', { name: 'About blend' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    const helpDialog = await body.findByRole('dialog', { name: 'About blend' });
    await expect(helpDialog).toHaveTextContent(BLEND_HELP_TEXT);
  }
};

export const PhoneHistoryControls: Story = {
  args: { layout: 'phone', inspector: true },
  globals: { theme: 'dark' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const undo = canvas.getByRole('button', { name: 'Undo' });
    const redo = canvas.getByRole('button', { name: 'Redo' });
    await expect(undo).toBeDisabled();
    await expect(redo).toBeDisabled();
    await expect(undo.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
  }
};

function pieceStory(width: number, height: number): Story {
  return {
    args: { layout: 'auto', inspector: true },
    parameters: {
      viewport: {
        options: {
          lab: { name: `${width} × ${height}`, styles: { width: `${width}px`, height: `${height}px` } }
        }
      }
    },
    globals: { viewport: { value: 'lab' } },
    play: async ({ canvasElement }) => {
      const canvas = within(canvasElement.ownerDocument.body);
      const open = canvas.queryByRole('button', { name: 'Open controls' });
      if (open) await userEvent.click(open);
      await expect(await canvas.findByRole('tab', { name: 'Layers' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      await userEvent.click(canvas.getByRole('tab', { name: /^Piece\b/ }));
      await waitFor(() => expect(canvas.getByLabelText('Canvas width')).toBeVisible());
      await expect(canvas.getByRole('heading', { name: 'Variation' })).toBeVisible();
      await expect(canvas.getByLabelText('Seed')).toBeVisible();
      await expect(canvas.getByText(SEED_PREVIEW_NOTE)).toBeVisible();
    }
  };
}
export const PieceDesktop = pieceStory(1440, 900);
export const PieceCompactDesktop = pieceStory(1024, 768);
export const PieceTablet = pieceStory(820, 1180);
export const PiecePhone = pieceStory(390, 844);

function layerJumpStory(width: number, height: number): Story {
  return {
    ...pieceStory(width, height),
    play: async ({ canvasElement }) => {
      const canvas = within(canvasElement.ownerDocument.body);
      const open = canvas.queryByRole('button', { name: 'Open controls' });
      if (open) await userEvent.click(open);
      const inspector = within(await canvas.findByRole('region', { name: 'Selected layer inspector' }));
      const line = inspector.getByText('Line', { selector: 'summary > span' });
      await userEvent.click(line);
      line.scrollIntoView({ block: 'center' });
      if (canvasElement.querySelector('.lab-controls[data-wide]')) {
        await expect(canvas.getByRole('button', { name: 'Add layer' })).toBeVisible();
        await expect(canvas.queryByRole('button', { name: /^Editing:/ })).toBeNull();
        return;
      }
      await waitFor(() => expect(canvas.getByRole('button', { name: /^Editing:/ })).toBeVisible());
    }
  };
}
export const LayerJumpDesktop = layerJumpStory(1440, 900);
export const LayerJumpTablet = layerJumpStory(820, 1180);
export const LayerJumpPhone = layerJumpStory(390, 844);

function recipeJsonStory(width: number, height: number, surface: 'dialog' | 'sheet'): Story {
  return {
    args: { layout: 'auto', inspector: true },
    parameters: {
      viewport: {
        options: {
          lab: { name: `${width} × ${height}`, styles: { width: `${width}px`, height: `${height}px` } }
        }
      }
    },
    globals: { viewport: { value: 'lab' } },
    play: async ({ canvasElement }) => {
      const body = within(canvasElement.ownerDocument.body);
      const open = body.queryByRole('button', { name: 'Open controls' });
      if (open?.getClientRects().length) await userEvent.click(open);
      await userEvent.click(body.getByRole('tab', { name: /^Piece\b/ }));

      const sectionElement = canvasElement.ownerDocument.querySelector<HTMLElement>(
        '[data-lab-path="recipe-json"]'
      );
      expect(sectionElement).toBeTruthy();
      const section = within(sectionElement as HTMLElement);
      const copy = section.getByRole('button', { name: 'Copy' });
      const expand = section.getByRole('button', { name: 'Expand' });
      await waitFor(() => expect(copy).toBeVisible());
      await expect(expand).toBeVisible();
      if (width < 1024) {
        expect(copy.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
        expect(expand.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
      }

      expand.scrollIntoView({ block: 'center' });
      await userEvent.click(expand);
      const editor = await body.findByRole('dialog', { name: 'Recipe JSON' });
      await waitFor(() =>
        expect(editor).toHaveAttribute('data-slot', surface === 'sheet' ? 'sheet-content' : 'dialog-content')
      );
      await waitFor(() =>
        expect(within(editor).getByRole('textbox', { name: /Working recipe/ })).toBeVisible()
      );
      await waitFor(() => expect(within(editor).getByRole('button', { name: 'Copy' })).toBeVisible());
      await waitFor(() => expect(within(editor).getByRole('button', { name: 'Close' })).toBeVisible());
      if (surface === 'sheet') {
        const rect = editor.getBoundingClientRect();
        expect(rect.width).toBeGreaterThanOrEqual(width - 1);
        expect(rect.height).toBeGreaterThanOrEqual(height - 1);
      }

      await userEvent.keyboard('{Escape}');
      // Radix keeps the closed dialog mounted until its exit animation ends.
      await waitFor(() => {
        if (editor.isConnected) expect(editor).toHaveAttribute('data-state', 'closed');
      });
      for (const animation of editor.getAnimations()) {
        if (animation instanceof CSSAnimation) animation.finish();
      }
      await waitFor(() =>
        expect(body.queryByRole('dialog', { name: 'Recipe JSON' })).not.toBeInTheDocument()
      );
      await waitFor(() => expect(expand).toHaveFocus());
    }
  };
}
export const RecipeJsonDesktop = recipeJsonStory(1440, 900, 'dialog');
export const RecipeJsonTablet = recipeJsonStory(820, 1180, 'dialog');
export const RecipeJsonPhone = recipeJsonStory(390, 844, 'sheet');
