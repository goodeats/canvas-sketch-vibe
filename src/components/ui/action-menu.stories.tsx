import type { Decorator, Meta, StoryObj } from '@storybook/react';
import { ActionMenu } from './action-menu';

const actionMenuDecorator: Decorator = (Story) => (
  <div className="dark flex min-h-24 items-start justify-end rounded-xl bg-background p-6 text-foreground">
    <Story />
  </div>
);

const meta = {
  title: 'UI/Action Menu',
  component: ActionMenu,
  decorators: [actionMenuDecorator],
  parameters: {
    layout: 'centered'
  }
} satisfies Meta<typeof ActionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    items: [
      { id: 'reset', label: 'Reset', onSelect: () => undefined },
      { id: 'rename', label: 'Rename', onSelect: () => undefined },
      { id: 'duplicate', label: 'Duplicate', onSelect: () => undefined }
    ]
  }
};

export const WithDestructive: Story = {
  args: {
    items: [
      { id: 'reset', label: 'Reset', onSelect: () => undefined },
      { id: 'rename', label: 'Rename', onSelect: () => undefined },
      { id: 'duplicate', label: 'Duplicate', onSelect: () => undefined },
      {
        id: 'delete',
        label: 'Delete',
        separatorBefore: true,
        variant: 'destructive',
        onSelect: () => undefined
      }
    ]
  }
};

export const WithDisabledItem: Story = {
  args: {
    items: [
      { id: 'reset', label: 'Reset', onSelect: () => undefined },
      { id: 'duplicate', label: 'Duplicating...', disabled: true, onSelect: () => undefined }
    ]
  }
};

export const CustomLabel: Story = {
  args: {
    label: 'More',
    items: [{ id: 'reset', label: 'Reset', onSelect: () => undefined }]
  }
};
