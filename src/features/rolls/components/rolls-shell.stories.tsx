import type { Meta, StoryObj } from '@storybook/react';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollsShell } from './rolls-shell';

const meta = {
  title: 'Rolls/App shell',
  component: RollsShell,
  parameters: {
    a11y: { test: 'error' },
    layout: 'fullscreen'
  },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <Story />
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof RollsShell>;

export default meta;
type Story = StoryObj<typeof meta>;

const shellArgs = {
  section: 'feed' as const,
  view: 'recent' as const,
  staging: true,
  children: <p className="p-4 text-sm">Recent</p>
};

export const DesktopLight: Story = {
  args: { ...shellArgs, layout: 'desktop', defaultOpen: true },
  globals: { theme: 'light' }
};

export const DesktopDark: Story = {
  ...DesktopLight,
  globals: { theme: 'dark' }
};

export const DesktopCollapsed: Story = {
  args: { ...shellArgs, layout: 'desktop', defaultOpen: false, defaultRightOpen: false },
  globals: { theme: 'light' }
};

export const PhoneLight: Story = {
  args: { ...shellArgs, layout: 'phone', className: 'min-h-[844px] w-[390px]' },
  globals: { theme: 'light' }
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: 'dark' }
};
