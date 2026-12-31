import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';
import { DesignRowPopover, PALETTE_EDITOR_POPOVER_CLASS, PaletteColorList } from '@/components/sidebar';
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
