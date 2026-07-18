import type { Meta, StoryObj } from '@storybook/react';
import { SketchSidebar } from './sketch-sidebar';
import { sketchSidebarDecorator } from '../stories/decorators';
import { mockSidebarSketches } from '../stories/fixtures';

const meta = {
  title: 'Sketches/Sidebar',
  component: SketchSidebar,
  decorators: [sketchSidebarDecorator],
  parameters: {
    layout: 'centered'
  },
  args: {
    isLoading: false,
    onCreateNew: () => undefined
  }
} satisfies Meta<typeof SketchSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {
  args: {
    sketches: mockSidebarSketches,
    selectedSketchId: 'sketch-2025-06-01'
  }
};

export const Loading: Story = {
  args: {
    sketches: [],
    isLoading: true
  }
};

export const EmptyMySketches: Story = {
  name: 'Empty my sketches',
  args: {
    sketches: mockSidebarSketches.filter((sketch) => sketch.category === 'example'),
    selectedSketchId: 'triangle-field-v1'
  }
};

export const SortedByUpdated: Story = {
  name: 'Sorted by last updated',
  args: {
    sketches: [...mockSidebarSketches].reverse(),
    selectedSketchId: 'triangle-field-v1'
  }
};

export const TallScroll: Story = {
  name: 'Tall scroll',
  parameters: {
    docs: {
      description: {
        story: 'Mirrors the app sidebar height with a scrollable list.'
      }
    }
  },
  args: {
    sketches: [
      ...mockSidebarSketches,
      ...mockSidebarSketches.map((sketch, index) => ({
        ...sketch,
        id: `${sketch.id}-copy-${index}`,
        name: `${sketch.name} (copy)`,
        updatedAt: '2026-01-01T12:00:00.000Z'
      }))
    ],
    selectedSketchId: 'sketch-2025-06-01'
  }
};
