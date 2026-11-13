import type { Meta, StoryObj } from '@storybook/react';
import { PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sidebar, SidebarProvider } from '@/components/ui/sidebar';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollSidebarBody } from './roll-sidebar';
import { RollsShell } from './rolls-shell';
import { Wordmark } from './wordmark';

const meta = {
  title: 'Rolls/App shell',
  component: RollsShell,
  parameters: {
    a11y: { test: 'error' },
    layout: 'fullscreen'
  },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof RollsShell>;

export default meta;
type Story = StoryObj<typeof meta>;

const shellArgs = { section: 'feed' as const, view: 'recent' as const, staging: true, children: null };

export const Expanded: Story = {
  args: { ...shellArgs, defaultOpen: true, children: <p className="p-6 text-sm">Recent</p> },
  globals: { theme: 'light' }
};

export const ExpandedDark: Story = {
  ...Expanded,
  globals: { theme: 'dark' }
};

export const Collapsed: Story = {
  args: { ...shellArgs, defaultOpen: false, children: <p className="p-6 text-sm">Recent</p> },
  globals: { theme: 'light' }
};

export const CollapsedDark: Story = {
  ...Collapsed,
  globals: { theme: 'dark' }
};

function MobileChrome() {
  return (
    <SidebarProvider>
      <div className="w-[390px] overflow-hidden border bg-background">
        <div className="flex h-12 items-center gap-2 border-b px-3">
          <Button type="button" variant="ghost" className="size-11" aria-label="Open navigation">
            <PanelLeft />
          </Button>
          <Wordmark className="text-foreground" />
        </div>
        <Sidebar collapsible="none" className="w-full">
          <RollSidebarBody section="feed" recent starred={false} staging />
        </Sidebar>
      </div>
    </SidebarProvider>
  );
}

export const Mobile: Story = {
  args: shellArgs,
  globals: { theme: 'light' },
  render: () => <MobileChrome />
};

export const MobileDark: Story = {
  args: shellArgs,
  globals: { theme: 'dark' },
  render: () => <MobileChrome />
};
