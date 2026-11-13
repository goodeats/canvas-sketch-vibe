import type { Meta, StoryObj } from '@storybook/react';
import { ModeToggle } from './mode-toggle';

const meta = {
  title: 'UI/Mode toggle',
  component: ModeToggle,
  parameters: { a11y: { test: 'error' } }
} satisfies Meta<typeof ModeToggle>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = { globals: { theme: 'light' } };
export const Dark: Story = { globals: { theme: 'dark' } };
