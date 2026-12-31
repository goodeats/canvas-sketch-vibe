import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { NumberInput } from './number-input';

export default { title: 'UI/Number input' } satisfies Meta;
export const Limits: StoryObj = {
  render: function Limits() {
    const [count, setCount] = useState(5000);
    const [size, setSize] = useState(2);
    return (
      <>
        <NumberInput aria-label="Count" count min={1} value={count} onValueChange={setCount} />
        <output aria-label="Preview count">{count}</output>
        <NumberInput aria-label="Size" min={0.01} step={0.1} value={size} onValueChange={setSize} />
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const size = canvas.getByLabelText('Size');
    await expect(size).toBeValid();
    await userEvent.clear(size);
    await userEvent.type(size, '5');
    await expect(size).toBeValid();
    await userEvent.clear(size);
    await userEvent.type(size, '.3');
    await expect(size).toHaveValue('.3');
    await userEvent.tab();
    await expect(size).toHaveValue('0.3');
    const count = canvas.getByLabelText('Count');
    await expect(count).toBeValid();
    for (const text of ['0', '2.5', '5000']) {
      await userEvent.clear(count);
      await userEvent.type(count, text);
      await expect(count).toBeInvalid();
      await expect(canvas.getByRole('alert')).toBeVisible();
    }
    await expect(canvas.getByLabelText('Preview count')).toHaveTextContent(/^500$/);
    await userEvent.clear(count);
    await userEvent.type(count, '3000');
    await expect(count).toBeValid();
    await expect(canvas.getByText(/may slow/)).toBeVisible();
  }
};
