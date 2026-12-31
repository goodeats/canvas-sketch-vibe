import type { Meta, StoryObj } from '@storybook/react';
import { Plus } from 'lucide-react';
import { MemoryRouter } from 'react-router';
import { expect } from 'storybook/test';
import { FrameDesignPanel } from '../sidebar/design-types/frame-design-panel';
import { SidebarPercentSlider } from '../sidebar/fields/sidebar-percent-field';
import { DesignVariantRow } from '../sidebar/shell/design-variant-row';
import { Button } from './button';
import { IconButton } from './icon-button';
import { Input } from './input';
import { SidebarProvider, SidebarTrigger } from './sidebar';
import { StandaloneLink } from './standalone-link';

export default { title: 'UI/Touch targets' } satisfies Meta;

export const Controls: StoryObj = {
  render: () => (
    <MemoryRouter>
      <SidebarProvider className="min-h-0 max-w-sm flex-col gap-2">
        <div className="flex gap-1">
          <SidebarTrigger aria-label="Open sketches" />
          <Button size="xs">Save</Button>
          <IconButton label="Add" size="icon-sm">
            <Plus />
          </IconButton>
        </div>
        <Input aria-label="Name" />
        <FrameDesignPanel
          canvasWidth={800}
          canvasHeight={600}
          onCanvasWidthChange={() => {}}
          onCanvasHeightChange={() => {}}
        />
        <DesignVariantRow onDelete={() => {}} onVisibleChange={() => {}}>
          Variant
        </DesignVariantRow>
        <SidebarPercentSlider id="preview" label="Preview width" value={50} onValueChange={() => {}} />
        <StandaloneLink to="/collections">Collection</StandaloneLink>
      </SidebarProvider>
    </MemoryRouter>
  ),
  play: async ({ canvasElement }) => {
    // Measure in a real viewport even when the Storybook runner ignores viewport presets.
    const frame = document.createElement('iframe');
    frame.height = '1200';
    document.body.append(frame);
    try {
      const doc = frame.contentDocument;
      if (!doc) throw new Error('Missing viewport');
      for (const style of document.querySelectorAll('style,link[rel="stylesheet"]')) {
        doc.head.append(style.cloneNode(true));
      }
      doc.body.append(canvasElement.cloneNode(true));
      await Promise.all(
        Array.from(
          doc.querySelectorAll('link'),
          (link) =>
            new Promise<void>((resolve, reject) => {
              link.onload = () => resolve();
              link.onerror = reject;
            })
        )
      );
      for (const width of [375, 1280]) {
        frame.width = String(width);
        for (const theme of ['light', 'dark']) {
          doc.documentElement.className = theme;
          const targets = doc.querySelectorAll('button,input,a');
          await expect(targets.length).toBeGreaterThanOrEqual(10);
          for (const target of targets) {
            const box = target.getBoundingClientRect();
            const minimum = width === 375 || target.matches('a,input[type=range]') ? 44 : 16;
            await expect(box.width).toBeGreaterThanOrEqual(minimum);
            await expect(box.height).toBeGreaterThanOrEqual(minimum);
            await expect(box.right).toBeLessThanOrEqual(width);
            if (width === 375 && target.matches('input:not([type=range])')) {
              await expect(doc.defaultView?.getComputedStyle(target).fontSize).toBe('16px');
            }
          }
        }
      }
    } finally {
      frame.remove();
    }
  }
};
