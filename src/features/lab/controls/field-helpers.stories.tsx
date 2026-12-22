import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { NumberField } from './field-helpers';

const PATH = 'layers.0.designs.size.min';

function NumberFieldDemo() {
  const [value, setValue] = useState<number | string>(1);
  const issues =
    typeof value === 'number' && value > 1
      ? [{ path: PATH, message: 'Too big: expected number to be <=1' }]
      : [];
  return (
    <div className="w-56 bg-surface-raised p-3">
      <NumberField label="Size min" path={PATH} value={value} issues={issues} onChange={setValue} />
      <output data-testid="number-value" className="mt-2 block text-xs">
        {String(value)}
      </output>
    </div>
  );
}

const meta = {
  title: 'Lab/NumberField',
  component: NumberFieldDemo,
  parameters: { layout: 'centered', a11y: { test: 'error' } }
} satisfies Meta<typeof NumberFieldDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Decimals: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('Size min');
    await userEvent.click(input);
    await userEvent.clear(input);
    await userEvent.type(input, '0.3');

    await expect(input).toHaveValue('0.3');
    await expect(canvas.getByTestId('number-value')).toHaveTextContent('0.3');
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument();
  }
};

export const LeadingDot: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('Size min');
    await userEvent.click(input);
    await userEvent.clear(input);
    await userEvent.type(input, '.3');

    await expect(input).toHaveValue('.3');
    await expect(canvas.getByTestId('number-value')).toHaveTextContent('0.3');
    await expect(canvas.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.tab();
    await expect(input).toHaveValue('0.3');
  }
};
