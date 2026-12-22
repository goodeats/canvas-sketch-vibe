import type { Meta, StoryObj } from '@storybook/react';
import { Copy, Dices } from 'lucide-react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { IconButton } from './icon-button';

const meta = {
  title: 'UI/IconButton',
  component: IconButton,
  parameters: { layout: 'centered' },
  args: {
    label: 'New seed',
    children: <Dices aria-hidden="true" />
  }
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Toolbar: Story = {
  render: (args) => (
    <div className="flex gap-2">
      <IconButton {...args} variant="outline" />
      <IconButton label="Copy seed" variant="outline">
        <Copy aria-hidden="true" />
      </IconButton>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    canvas.getByRole('button', { name: 'New seed' }).focus();
    await expect(await body.findByRole('tooltip')).toHaveTextContent('New seed');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('tooltip')).not.toBeInTheDocument());
  }
};
