import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { fieldRoll } from '../stories/fixtures';
import { RollDetail } from './roll-detail';

const meta = {
  title: 'Rolls/Detail',
  component: RollDetail,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="dark">
          <Story />
        </div>
      </MemoryRouter>
    )
  ],
  args: { roll: fieldRoll, backHref: '/rolls' }
} satisfies Meta<typeof RollDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const Starred: Story = {
  args: { roll: { ...fieldRoll, starred: true } }
};
