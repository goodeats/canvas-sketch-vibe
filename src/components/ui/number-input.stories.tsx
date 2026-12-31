import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { expect, fireEvent, userEvent, within } from 'storybook/test';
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

export const ExternalUpdate: StoryObj = {
  render: function ExternalUpdate() {
    const [value, setValue] = useState(1);
    return (
      <>
        <NumberInput aria-label="Opacity value" min={0} max={1} value={value} onValueChange={setValue} />
        <input
          aria-label="Opacity slider"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={typeof value === 'number' ? value : 1}
          onChange={(event) => setValue(Number(event.currentTarget.value))}
        />
        <output aria-label="Committed opacity">{value}</output>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText('Opacity value');
    await userEvent.click(input);
    await userEvent.clear(input);
    await userEvent.type(input, '0.3');
    await expect(input).toHaveValue('0.3');
    await expect(input).toHaveFocus();
    fireEvent.change(canvas.getByLabelText('Opacity slider'), { target: { value: '0.45' } });
    await expect(canvas.getByLabelText('Committed opacity')).toHaveTextContent('0.45');
    await expect(input).toHaveValue('0.45');
  }
};
