import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from 'storybook/test';
import { LabStage } from './lab-stage';
export default {
  title: 'Lab/Preview states',
  component: LabStage,
  args: { title: 'Study', width: 320, height: 200, onOpenPiece: () => {}, svg: null, error: null },
  decorators: [
    (Story) => (
      <div className="flex h-96">
        <Story />
      </div>
    )
  ]
} satisfies Meta<typeof LabStage>;
type Story = StoryObj<typeof LabStage>;
export const Loading: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent('Preparing preview');
  }
};
export const Updating: Story = {
  args: {
    pending: true,
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><path fill="teal" d="M160 10L310 190H10Z"/></svg>'
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('Updating preview…');
    await expect(canvas.getByRole('img', { name: 'Study preview' })).toBeVisible();
  }
};
export const Failed: Story = {
  args: { error: 'Preview unavailable' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('status')).toBeNull();
    await expect(canvas.getByText('Preview unavailable')).toBeVisible();
  }
};
