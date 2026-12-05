import { StoryDataRouter } from '@features/rolls/stories/story-data-router';
import type { Meta, StoryObj } from '@storybook/react';
import { type HomeCounts, HomeDashboard } from './home-dashboard';

const counts: HomeCounts = {
  rolls: 12,
  starred: 3,
  shares: 1,
  savedDesigns: 2,
  artworks: 12,
  collections: 1,
  offers: 0,
  publications: 0,
  campaigns: 0
};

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
  args: { staging: true, counts, layout: 'desktop' },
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
  args: { staging: false, counts, layout: 'phone' },
  render: (args) => (
    <div className="min-h-[844px] w-[390px]">
      <HomeDashboard {...args} />
    </div>
  ),
  globals: { theme: 'light' }
};

export const PhoneDark: Story = {
  ...PhoneLight,
  globals: { theme: 'dark' }
};
