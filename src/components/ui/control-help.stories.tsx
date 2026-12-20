import type { Meta, StoryObj } from '@storybook/react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { SEED_HELP_TEXT } from '@/lib/seed-copy';

import { ControlHelp } from './control-help';

const meta = {
  title: 'UI/ControlHelp',
  component: ControlHelp,
  parameters: { layout: 'centered', a11y: { test: 'error' } },
  args: {
    text: SEED_HELP_TEXT,
    label: 'About seed'
  }
} satisfies Meta<typeof ControlHelp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const help = canvas.getByRole('button', { name: 'About seed' });
    help.focus();
    await expect(await body.findByRole('tooltip')).toHaveTextContent(SEED_HELP_TEXT);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('tooltip')).not.toBeInTheDocument());
  }
};

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'About seed' }));
    await expect(canvas.getByRole('button', { name: 'About seed' })).toHaveAttribute('aria-expanded', 'true');
    const dialog = await body.findByRole('dialog');
    await expect(dialog).toHaveAttribute('data-state', 'open');
    await expect(dialog).toHaveTextContent(SEED_HELP_TEXT);
  }
};
