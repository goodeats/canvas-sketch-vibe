import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import { feedPage, nightRoll, tallRoll, thumbnail, wideRoll } from '../stories/fixtures';
import { StoryDataRouter } from '../stories/story-data-router';
import { RollFeed, RollSkeletonGrid } from './roll-feed';

const meta = {
  title: 'Rolls/Feed',
  component: RollFeed,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <StoryDataRouter>
        <SidebarProvider>
          <Story />
        </SidebarProvider>
      </StoryDataRouter>
    )
  ]
} satisfies Meta<typeof RollFeed>;

export default meta;
type Story = StoryObj<typeof meta>;

const mixed = feedPage({ rolls: [feedPage().rolls[0], wideRoll, nightRoll, tallRoll] });

export const Recent: Story = {
  args: { page: mixed, thumbnailSrc: thumbnail },
  globals: { theme: 'light' }
};
export const RecentDark: Story = { ...Recent, globals: { theme: 'dark' } };

export const FiltersActive: Story = {
  args: {
    page: feedPage({ filters: { ...feedPage().filters, recipe: 'night-grid' } }),
    thumbnailSrc: thumbnail
  },
  globals: { theme: 'light' }
};
export const FiltersActiveDark: Story = { ...FiltersActive, globals: { theme: 'dark' } };

export const EmptyLibrary: Story = { args: { page: feedPage({ rolls: [] }) }, globals: { theme: 'light' } };
export const EmptyLibraryDark: Story = { ...EmptyLibrary, globals: { theme: 'dark' } };

export const Starred: Story = {
  args: {
    page: feedPage({ rolls: [nightRoll], filters: { ...feedPage().filters, starred: true } }),
    thumbnailSrc: thumbnail
  },
  globals: { theme: 'light' }
};
export const StarredDark: Story = { ...Starred, globals: { theme: 'dark' } };

export const EmptyStarred: Story = {
  args: { page: feedPage({ rolls: [], filters: { ...feedPage().filters, starred: true } }) },
  globals: { theme: 'light' }
};
export const EmptyStarredDark: Story = { ...EmptyStarred, globals: { theme: 'dark' } };

export const EmptyFilters: Story = {
  args: { page: feedPage({ rolls: [], filters: { ...feedPage().filters, q: 'zzzz' } }) },
  globals: { theme: 'light' }
};
export const EmptyFiltersDark: Story = { ...EmptyFilters, globals: { theme: 'dark' } };

export const FeedError: Story = {
  name: 'Error',
  args: { page: feedPage({ rolls: [], error: 'invalid rolls cursor' }) },
  globals: { theme: 'light' }
};
export const FeedErrorDark: Story = { ...FeedError, globals: { theme: 'dark' } };

export const Loading: Story = {
  args: { page: feedPage() },
  globals: { theme: 'light' },
  render: () => <RollSkeletonGrid />
};
export const LoadingDark: Story = { ...Loading, globals: { theme: 'dark' } };

const phoneFrame = (Story: () => ReactNode) => (
  <div
    data-layout="phone"
    className="app-panels mx-auto min-h-[844px] w-[390px] max-w-full overflow-hidden border bg-background"
  >
    <Story />
  </div>
);

export const Phone: Story = {
  args: { page: mixed, thumbnailSrc: thumbnail, phone: true },
  globals: { theme: 'light' },
  decorators: [phoneFrame]
};
export const PhoneDark: Story = { ...Phone, globals: { theme: 'dark' } };
