import type { Meta, StoryObj } from '@storybook/react';
import { SidebarMenu } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SketchSidebarItem } from './sketch-sidebar-item';
import { sketchSidebarDecorator } from '../stories/decorators';
import {
  mockStarterSketch,
  mockUserSketch,
  mockUserSketchNoDescription
} from '../stories/fixtures';

const meta = {
  title: 'Sketches/List Item',
  component: SketchSidebarItem,
  decorators: [
    sketchSidebarDecorator,
    (Story) => (
      <TooltipProvider delayDuration={300}>
        <SidebarMenu>
          <Story />
        </SidebarMenu>
      </TooltipProvider>
    )
  ],
  parameters: {
    layout: 'centered'
  },
  args: {
    isActive: false
  }
} satisfies Meta<typeof SketchSidebarItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    sketch: mockStarterSketch
  }
};

export const Active: Story = {
  args: {
    sketch: mockStarterSketch,
    isActive: true
  }
};

export const WithScriptEditor: Story = {
  name: 'Script editor',
  args: {
    sketch: mockUserSketch
  }
};

export const NoUserDescription: Story = {
  name: 'No description (popover only)',
  args: {
    sketch: mockUserSketchNoDescription
  }
};

export const ListPreview: Story = {
  name: 'List preview',
  args: {
    sketch: mockUserSketch,
    isActive: false
  },
  render: () => (
    <TooltipProvider delayDuration={300}>
      <SidebarMenu>
        <SketchSidebarItem sketch={mockUserSketch} isActive />
        <SketchSidebarItem sketch={mockUserSketchNoDescription} isActive={false} />
        <SketchSidebarItem sketch={mockStarterSketch} isActive={false} />
      </SidebarMenu>
    </TooltipProvider>
  )
};
