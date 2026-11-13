import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { SidebarProvider } from '@/components/ui/sidebar';
import { feedPage, thumbnail } from '../stories/fixtures';
import { RollFeed, RollSkeletonGrid } from './roll-feed';
import { RollSidebar } from './roll-sidebar';

const meta = {
  title: 'Rolls/Feed',
  component: RollFeed,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <SidebarProvider className="dark min-h-80">
          <Story />
        </SidebarProvider>
      </MemoryRouter>
    )
  ]
} satisfies Meta<typeof RollFeed>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Recent: Story = {
  args: { page: feedPage(), thumbnailSrc: thumbnail }
};

export const EmptyLibrary: Story = {
  args: { page: feedPage({ rolls: [] }) }
};

export const EmptyStarred: Story = {
  args: { page: feedPage({ rolls: [], filters: { ...feedPage().filters, view: 'starred' } }) }
};

export const EmptyFilters: Story = {
  args: { page: feedPage({ rolls: [], filters: { ...feedPage().filters, q: 'zzzz' } }) }
};

export const FeedError: Story = {
  name: 'Error',
  args: { page: feedPage({ rolls: [], error: 'invalid rolls cursor' }) }
};

export const Loading: Story = {
  args: { page: feedPage() },
  render: () => <RollSkeletonGrid />
};

export const Sidebar: Story = {
  args: { page: feedPage() },
  render: () => (
    <div className="flex h-80">
      <RollSidebar section="feed" view="recent" staging />
    </div>
  )
};
