import type { Meta, StoryObj } from '@storybook/react';
import { fieldRoll, nightRoll, tallRoll, thumbnail, wideRoll } from '../stories/fixtures';
import { JustifiedGrid, JustifiedItem } from './justified-grid';

const rolls = [fieldRoll, wideRoll, nightRoll, tallRoll];

function Wall() {
  return (
    <JustifiedGrid>
      {rolls.map((roll) => (
        <JustifiedItem key={roll.id} ratio={roll.canvasWidth / roll.canvasHeight}>
          <img
            src={thumbnail}
            alt=""
            className="size-full rounded-[6px] bg-mat object-cover ring-1 ring-mat-ring ring-inset"
          />
        </JustifiedItem>
      ))}
    </JustifiedGrid>
  );
}

const meta = {
  title: 'Rolls/Justified grid',
  component: JustifiedGrid,
  parameters: { a11y: { test: 'error' } }
} satisfies Meta<typeof JustifiedGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = {
  args: { children: null },
  globals: { theme: 'light' },
  render: () => <Wall />
};
export const Dark: Story = {
  args: { children: null },
  globals: { theme: 'dark' },
  render: () => <Wall />
};
