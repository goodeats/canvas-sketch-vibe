import type { Meta, StoryObj } from '@storybook/react';

import { EditorLayout } from '@/components/layout/editor-layout';
import { LibraryLayout } from '@/components/layout/library-layout';
import { PageTitle } from '@/components/ui/section-header';
import { StoryDataRouter } from '@/features/rolls/stories/story-data-router';

const meta = {
  title: 'Rolls/Layouts',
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
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const LibraryDesktop: Story = {
  render: () => (
    <LibraryLayout
      section="feed"
      staging={false}
      layout="desktop"
      defaultOpen
      title={<PageTitle>Recent</PageTitle>}
    >
      <p className="library-page text-sm text-muted-foreground">
        Library pages keep the left nav and leave the right column out.
      </p>
    </LibraryLayout>
  ),
  globals: { theme: 'light' }
};

export const LibraryIconRail: Story = {
  render: () => (
    <LibraryLayout
      section="home"
      staging={false}
      layout="desktop"
      defaultOpen={false}
      title={<PageTitle>Home</PageTitle>}
    >
      <p className="library-page text-sm text-muted-foreground">
        Collapsed nav is an icon rail. Labels stay in the tooltip, not clipped in the rail.
      </p>
    </LibraryLayout>
  ),
  globals: { theme: 'light' }
};

export const LibraryPhone: Story = {
  render: () => (
    <LibraryLayout
      section="feed"
      starred
      staging={false}
      layout="phone"
      className="min-h-[844px] w-[390px]"
      title={<PageTitle>Starred</PageTitle>}
    >
      <p className="library-page text-sm text-muted-foreground">Phone library. Bottom tabs, no inspector.</p>
    </LibraryLayout>
  ),
  globals: { theme: 'light' }
};

export const EditorDesktop: Story = {
  render: () => (
    <EditorLayout
      staging={false}
      layout="desktop"
      defaultOpen={false}
      defaultRightOpen
      title={<PageTitle>Lab</PageTitle>}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Lab controls</h2>
          <p className="text-sm text-muted-foreground">One controls edge, on the right.</p>
        </section>
      }
    >
      <p className="p-6 text-sm">Canvas</p>
    </EditorLayout>
  ),
  globals: { theme: 'dark' }
};

export const SketchEditorDesktop: Story = {
  render: () => (
    <EditorLayout
      section="sketches"
      staging={false}
      layout="desktop"
      defaultOpen={false}
      defaultRightOpen
      title={<PageTitle>Untitled Sketch</PageTitle>}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Sketches</h2>
          <p className="text-sm text-muted-foreground">
            Workspace list and mode switch live on the controls edge.
          </p>
        </section>
      }
    >
      <p className="p-6 text-sm">Preview and inspector</p>
    </EditorLayout>
  ),
  globals: { theme: 'light' }
};

export const EditorPhone: Story = {
  render: () => (
    <EditorLayout
      staging={false}
      layout="phone"
      className="min-h-[844px] w-[390px]"
      title={<PageTitle>Lab</PageTitle>}
      right={
        <section className="flex flex-col gap-2 p-4">
          <h2 className="text-sm font-medium">Details</h2>
          <p className="text-sm text-muted-foreground">On a phone this opens as a full-screen sheet.</p>
        </section>
      }
    >
      <p className="p-4 text-sm">Canvas</p>
    </EditorLayout>
  ),
  globals: { theme: 'light' }
};
