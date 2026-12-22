import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { NEW_SEED_TOOLTIP, SEED_COPIED_MESSAGE, SEED_HELP_TEXT, SEED_PREVIEW_NOTE } from '@/lib/seed-copy';

import { LabSeedControl } from './lab-seed-control';

function SeedControlDemo({ initialSeed = 'jrpi8n2a', copied }: { initialSeed?: string; copied?: boolean }) {
  const [seed, setSeed] = useState(initialSeed);
  const [copiedState, setCopiedState] = useState(copied ?? false);

  return (
    <div className="lab-controls w-[min(100%,22rem)] border border-hairline bg-surface-raised p-3">
      <LabSeedControl
        seed={seed}
        onSeed={setSeed}
        onDice={() => setSeed(`seed-${Date.now().toString(36)}`)}
        copied={copied !== undefined ? copiedState : undefined}
        onCopiedChange={copied !== undefined ? setCopiedState : undefined}
      />
    </div>
  );
}

const meta = {
  title: 'Lab/SeedControl',
  component: SeedControlDemo,
  parameters: { layout: 'centered', a11y: { test: 'error' } }
} satisfies Meta<typeof SeedControlDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);

    await expect(canvas.getByLabelText('Seed')).toHaveValue('jrpi8n2a');
    await expect(canvas.getByRole('button', { name: 'New seed' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Copy seed' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'About seed' })).toBeVisible();
    await expect(canvas.getByText(SEED_PREVIEW_NOTE)).toBeVisible();
    await expect(canvas.getByRole('status')).toHaveAttribute('aria-live', 'polite');

    canvas.getByRole('button', { name: 'New seed' }).focus();
    await expect(await body.findByRole('tooltip')).toHaveTextContent(NEW_SEED_TOOLTIP);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('tooltip')).not.toBeInTheDocument());
  }
};

export const Copied: Story = {
  args: { copied: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Seed copied' })).toBeVisible();
    await expect(canvas.getByRole('status')).toHaveTextContent(SEED_COPIED_MESSAGE);
    await expect(canvas.getByText(SEED_PREVIEW_NOTE)).toBeVisible();
  }
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('Seed');
    await userEvent.click(input);
    await expect(input).toHaveFocus();
  }
};

export const HelpOpen: Story = {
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

export const CopyFeedback: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const writeText = fn(async () => undefined);
    Object.defineProperty(canvasElement.ownerDocument.defaultView?.navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    });

    await userEvent.click(canvas.getByRole('button', { name: 'Copy seed' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('jrpi8n2a'));
    await expect(canvas.getByRole('button', { name: 'Seed copied' })).toBeVisible();
    await expect(canvas.getByRole('status')).toHaveTextContent(SEED_COPIED_MESSAGE);
  }
};
