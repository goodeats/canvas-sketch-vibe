import type { Meta, StoryObj } from '@storybook/react';
import type { ReactNode } from 'react';
import { SidebarProvider } from '@/components/ui/sidebar';
import { PromptGenerateCluster } from './prompt-generate-cluster';
import { PromptDocumentMenu } from './prompt-document-menu';
import { PromptWorkspaceToolbar } from './prompt-workspace-toolbar';
import {
  WorkspaceToolbarActionsProvider,
  WorkspaceToolbarActionsSlot
} from './workspace-toolbar-context';

function StoryFrame({ children }: { children: ReactNode }) {
  return (
    <WorkspaceToolbarActionsProvider>
      <SidebarProvider className="dark w-full text-foreground">
        <div className="w-full overflow-hidden rounded-xl border border-border/70 bg-background shadow-lg">
          {children}
        </div>
      </SidebarProvider>
    </WorkspaceToolbarActionsProvider>
  );
}

const meta = {
  title: 'Workspace/Prompt Toolbar',
  component: PromptWorkspaceToolbar,
  decorators: [
    (Story) => (
      <StoryFrame>
        <Story />
      </StoryFrame>
    )
  ],
  parameters: { layout: 'fullscreen' },
  args: {
    documentTitle: 'Sunset Lake Mosaic',
    promptText: 'A geometric mosaic of warm sunset colors over a calm lake',
    modelLabel: 'stabilityai/stable-diffusion-2-1',
    providerLabel: 'huggingface',
    filename: 'sunset-lake-mosaic.png',
    dimensions: '512×512'
  }
} satisfies Meta<typeof PromptWorkspaceToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithSelection: Story = {
  render: (args) => (
    <>
      <PromptWorkspaceToolbar {...args} />
      <WorkspaceToolbarActionsSlot>
        <PromptGenerateCluster
          status="ready"
          canGenerate
          isGenerating={false}
          onGenerate={() => undefined}
        />
        <PromptDocumentMenu hasSelection isStarred />
      </WorkspaceToolbarActionsSlot>
    </>
  )
};

export const Library: Story = {
  args: {
    documentTitle: 'Prompt library',
    promptText: undefined,
    modelLabel: undefined,
    providerLabel: undefined,
    filename: undefined,
    dimensions: undefined
  },
  render: (args) => (
    <>
      <PromptWorkspaceToolbar {...args} />
      <WorkspaceToolbarActionsSlot>
        <PromptGenerateCluster
          status="ready"
          canGenerate
          isGenerating={false}
          onGenerate={() => undefined}
        />
        <PromptDocumentMenu hasSelection={false} />
      </WorkspaceToolbarActionsSlot>
    </>
  )
};
