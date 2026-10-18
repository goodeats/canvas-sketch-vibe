import type { Meta, StoryObj } from '@storybook/react';
import { sidebarDecorator } from '../stories/decorators';
import { DesignSidebarStackDemo } from '../stories/design-sidebar-stack-demo';

const meta = {
  title: 'Sidebar/Overview/Design Sidebar',
  decorators: [sidebarDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullStack: Story = {
  render: () => <DesignSidebarStackDemo />
};

export const FullStackFlatBackground: Story = {
  name: 'Full stack (flat background)',
  render: () => <DesignSidebarStackDemo showLayeredBackground={false} />
};
