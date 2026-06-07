import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { buildSketchDraft } from '@shared/sketch';
import type { SketchDraft } from '@shared/sketch';
import { SidebarProvider } from '@/components/ui/sidebar';
import { mockSelectedSketch, noopHandlers, toolbarDefaults } from '@features/editor/stories/fixtures';
import { SketchDocumentMenu } from './sketch-document-menu';
import { SketchSaveCluster } from './sketch-save-cluster';
import { SketchWorkspaceToolbar } from './sketch-workspace-toolbar';
import {
  WorkspaceToolbarActionsProvider,
  WorkspaceToolbarActionsSlot
} from './workspace-toolbar-context';

function EditorFormProvider({ children }: { children: ReactNode }) {
  const form = useForm<SketchDraft>({
    defaultValues: buildSketchDraft(undefined, { sketchCount: 3 })
  });

  return <FormProvider {...form}>{children}</FormProvider>;
}

function ToolbarStoryFrame({ children }: { children: ReactNode }) {
  return (
    <EditorFormProvider>
      <WorkspaceToolbarActionsProvider>
        <SidebarProvider className="dark w-full text-foreground">
          <div className="w-full overflow-hidden rounded-xl border border-border/70 bg-background shadow-lg">
            {children}
          </div>
        </SidebarProvider>
      </WorkspaceToolbarActionsProvider>
    </EditorFormProvider>
  );
}

const editorCtx = {
  ...toolbarDefaults,
  handlers: noopHandlers,
  isPersisted: true,
  selectedSketch: mockSelectedSketch
};

const persistedActions = (
  <WorkspaceToolbarActionsSlot>
    <SketchSaveCluster ctx={editorCtx} isDirty />
    <SketchDocumentMenu ctx={editorCtx} onOpenMetadata={() => undefined} />
  </WorkspaceToolbarActionsSlot>
);

const meta = {
  title: 'Workspace/Toolbar',
  component: SketchWorkspaceToolbar,
  decorators: [
    (Story) => (
      <ToolbarStoryFrame>
        <Story />
      </ToolbarStoryFrame>
    )
  ],
  parameters: {
    layout: 'fullscreen'
  },
  args: {
    sketchName: 'Example Image Stack',
    sketchDescription: 'Two composited source images on one layer.',
    sceneSummary: 'Image triangle mosaic · Grid · Random',
    sketchType: 'imageTriangleMosaic',
    selectedSketchId: 'example-image-stack'
  }
} satisfies Meta<typeof SketchWorkspaceToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {
  render: (args) => (
    <>
      <SketchWorkspaceToolbar {...args} />
      {persistedActions}
    </>
  ),
  parameters: {
    viewport: { defaultViewport: 'desktop' }
  }
};

export const Tablet: Story = {
  ...Desktop,
  parameters: {
    viewport: { defaultViewport: 'tablet' }
  }
};

export const Mobile: Story = {
  ...Desktop,
  parameters: {
    viewport: { defaultViewport: 'mobile1' }
  }
};

export const Unsaved: Story = {
  args: {
    sketchName: 'Untitled Sketch',
    sceneSummary: 'Triangle field · Grid · Center',
    sketchType: 'triangleField',
    selectedSketchId: undefined
  }
};
