import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { Button } from '@/components/ui/button';
import { ExportSheet } from './export-sheet';

function SheetDemo({ mobileHint }: { mobileHint?: boolean }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="flex min-h-[480px] flex-col gap-3 p-4">
      {mobileHint ? <p className="text-muted-foreground text-sm">Narrow viewport → bottom drawer.</p> : null}
      <Button type="button" className="min-h-11 w-fit" onClick={() => setOpen(true)}>
        Open export
      </Button>
      <ExportSheet
        open={open}
        onOpenChange={setOpen}
        target={{
          kind: 'roll',
          rollId: 'roll_demo',
          title: 'field-notes',
          seed: 'alpha-seed',
          canvasWidth: 1080,
          canvasHeight: 1920
        }}
      />
    </div>
  );
}

const meta = {
  title: 'Export/Sheet',
  component: SheetDemo,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    )
  ]
} satisfies Meta<typeof SheetDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {
  globals: { theme: 'light' },
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const DesktopDark: Story = {
  globals: { theme: 'dark' },
  parameters: { viewport: { defaultViewport: 'desktop' } }
};

export const MobileDrawer: Story = {
  globals: { theme: 'light' },
  args: { mobileHint: true },
  parameters: { viewport: { defaultViewport: 'mobile1' } }
};
