import { StoryDataRouter } from '@features/rolls/stories/story-data-router';
import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from 'storybook/test';
import { HomeDashboard } from './home-dashboard';

const recent = ['pick-a', 'pick-b', 'pick-c', 'pick-d', 'step-3', 'step-4'].map((id) => ({
  id,
  recipe: 'First piece',
  seed: id,
  src: new URL(`../../../docs/guides/first-image/images/first-piece-${id}.png`, import.meta.url).href
}));
const meta = {
  title: 'Home/Dashboard',
  component: HomeDashboard,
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
} satisfies Meta<typeof HomeDashboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesktopLight: Story = {
  args: { staging: true, recent, layout: 'desktop' },
  render: (args) => (
    <div className="min-h-[900px]">
      <HomeDashboard {...args} />
    </div>
  ),
  globals: { theme: 'light' }
};

export const DesktopDark: Story = {
  ...DesktopLight,
  globals: { theme: 'dark' }
};

export const PhoneLight: Story = {
  args: { staging: false, recent, layout: 'phone' },
  render: (args) => (
    <div className="min-h-[844px] w-[375px]">
      <HomeDashboard {...args} />
    </div>
  ),
  globals: { theme: 'light' }
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: 'dark' }
};

export const Empty: Story = {
  args: { staging: false, recent: [], layout: 'phone' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Create your first sketch' })).toBeVisible();
    await expect(within(canvas.getByRole('main')).queryByRole('img')).toBeNull();
    await expect(within(canvas.getByRole('main')).getByRole('link', { name: 'New sketch' })).toHaveAttribute(
      'href',
      '/new'
    );
  }
};
