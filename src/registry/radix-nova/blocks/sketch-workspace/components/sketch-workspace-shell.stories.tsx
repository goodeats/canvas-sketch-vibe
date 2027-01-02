import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { EditorLayout } from '@/components/layout/editor-layout';
import { DesignRowPopover, PALETTE_EDITOR_POPOVER_CLASS, PaletteColorList } from '@/components/sidebar';
import { PageTitle } from '@/components/ui/section-header';
import { StoryDataRouter } from '@/features/rolls/stories/story-data-router';
import { SketchWorkspaceShell } from './sketch-workspace-shell';

export default {
  title: 'Workspace/Mobile inspector',
  globals: { viewport: { value: 'phone375' } },
  parameters: {
    layout: 'fullscreen',
    viewport: {
      options: {
        wide: { name: 'Desktop', styles: { width: '1440px', height: '900px' }, type: 'desktop' },
        phone375: { name: 'Phone', styles: { width: '375px', height: '667px' }, type: 'mobile' }
      }
    }
  },
  render: () => (
    <SketchWorkspaceShell
      variant="simple"
      headerTitle="Preview"
      sidebar={null}
      preview={
        <PanZoomCanvas className="min-h-0 flex-1" contentClassName="!h-full !w-full" label="Preview">
          <div className="size-full bg-muted" data-testid="preview" />
        </PanZoomCanvas>
      }
      inspector={
        <>
          <input aria-label="Name" />
          <DesignRowPopover title="Palette" className={PALETTE_EDITOR_POPOVER_CLASS}>
            <PaletteColorList
              palette={Array.from({ length: 8 }, (_, i) => ({
                id: String(i),
                color: '#abcdef',
                visible: true
              }))}
              onPaletteChange={() => {}}
            />
          </DesignRowPopover>
        </>
      }
    />
  )
} satisfies Meta;

export const Inspector: StoryObj = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bar = canvas.getByRole('button', { name: 'Open inspector' });
    const preview = canvas.getByTestId('preview');
    const height = preview.clientHeight;
    await userEvent.click(bar);
    await expect(preview.clientHeight).toBeLessThan(height);
    await expect(preview.clientHeight).toBeGreaterThan(0);
    const input = canvas.getByLabelText('Name');
    await userEvent.type(input, 'Draft');
    await userEvent.click(bar);
    await expect(input).not.toBeVisible();
    await userEvent.click(bar);
    await expect(input).toHaveValue('Draft');
  }
};
export const Palette: StoryObj = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Open inspector' }));
    const trigger = canvas.getByRole('button', { name: 'Palette settings' });
    await userEvent.click(trigger);
    const dialog = await within(document.body).findByRole('dialog');
    const hex = within(dialog).getAllByLabelText(/ hex$/i)[0];
    await waitFor(() => expect(hex.clientWidth).toBeGreaterThan(80));
    dialog.scrollTop = dialog.scrollHeight;
    const close = within(dialog).getByRole('button', { name: 'Close' });
    await expect(close.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    await userEvent.click(close);
    await waitFor(() => expect(trigger).toHaveFocus());
  }
};

export const Embedded: StoryObj = {
  globals: { viewport: { value: 'wide' } },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ],
  render: () => (
    <EditorLayout
      section="sketches"
      staging={false}
      layout="desktop"
      defaultRightOpen
      title={<PageTitle>Preview</PageTitle>}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Sketches</h2>
          <p className="text-sm text-muted-foreground">List stays on the shared controls edge.</p>
        </section>
      }
    >
      <SketchWorkspaceShell
        embedded
        variant="simple"
        headerTitle="Preview"
        sidebar={null}
        preview={
          <PanZoomCanvas className="min-h-0 flex-1" contentClassName="!h-full !w-full" label="Preview">
            <div className="size-full bg-muted" data-testid="preview" />
          </PanZoomCanvas>
        }
        inspector={<input aria-label="Name" />}
      />
    </EditorLayout>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Preview' })).toBeVisible();
    await expect(canvas.getByLabelText('Name')).toBeVisible();
    await expect(canvasElement.querySelector('[data-app-header="unified"]')).toBeTruthy();
    await expect(canvas.getByRole('link', { name: 'Sketch editor' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Open sketches' })).toBeNull();
  }
};

export const Desktop: StoryObj = {
  globals: { viewport: { value: 'wide' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Name')).toBeVisible();
    const frame = canvas.getByTestId('preview');
    const toolbar = canvas.getByLabelText('Zoom controls');
    await waitFor(() =>
      expect(frame.getBoundingClientRect().bottom).toBeLessThanOrEqual(toolbar.getBoundingClientRect().top)
    );
    await expect(frame.clientHeight).toBeGreaterThan(0);
  }
};
