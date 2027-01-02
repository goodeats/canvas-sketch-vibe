import type { Meta, StoryObj } from '@storybook/react';
import { expect, fn, waitFor, within } from 'storybook/test';
import { SidebarProvider } from '@/components/ui/sidebar';
import {
  useWorkspaceToolbarActionsMount,
  WorkspaceToolbarActionsProvider
} from '@/registry/radix-nova/blocks/sketch-workspace/components/workspace-toolbar-context';
import { usePromptActions } from '../hooks/use-prompt-actions';
import { libraryDecorator, submittedIntent } from '../stories/decorators';
import {
  mockGenerationCatalogConfigured,
  mockGenerationCatalogUnconfigured,
  mockGenerationCreditsAvailable,
  mockGenerationCreditsPermissionRequired,
  savedPrompt
} from '../stories/fixtures';
import { HuggingFaceCreditsIndicator } from './hugging-face-credits-indicator';
import { GenerationUnavailable } from './prompt-generation-panel';
import { PromptLibraryGrid, PromptLibraryPreview } from './prompt-library-grid';
import { PromptLibrarySidebar } from './prompt-library-sidebar';
import { PromptWorkspace } from './prompt-workspace';
import { PromptWorkspaceActions } from './prompt-workspace-actions';
import { RenamePromptDialog } from './rename-prompt-dialog';
import { StarredPromptImportPopover } from './starred-prompt-import-popover';

export default {
  title: 'Generation/Prompt Library',
  decorators: [libraryDecorator],
  parameters: { a11y: { test: 'error' } }
} satisfies Meta;
type Story = StoryObj;
const items = [savedPrompt];
const light = { theme: 'light' };
export const Grid: Story = {
  render: () => <PromptLibraryGrid items={items} selectedPromptId="lake" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/prompts/lake');
  }
};
export const EmptyGrid: Story = { globals: light, render: () => <PromptLibraryGrid items={[]} /> };
export const Preview: Story = {
  render: () => <PromptLibraryPreview item={savedPrompt} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: savedPrompt.prompt })).toBeVisible();
  }
};
export const EmptyPreview: Story = { globals: light, render: () => <PromptLibraryPreview item={null} /> };
const sidebar = { items, isLoading: false, onToggleStar: fn(), onDelete: fn(), onRename: async () => {} };
export const Sidebar: Story = {
  decorators: [
    (Story) => (
      <SidebarProvider>
        <Story />
      </SidebarProvider>
    )
  ],
  render: function SavedSidebar() {
    const { updatePrompt, deletePrompt, isUpdating } = usePromptActions();
    return (
      <PromptLibrarySidebar
        items={items}
        isLoading={false}
        isUpdating={isUpdating}
        onToggleStar={(item) => updatePrompt(item.id, { starred: !item.starred })}
        onDelete={(item) => deletePrompt(item.id)}
        onRename={async (item, name) => updatePrompt(item.id, { name })}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Unstar prompt' }));
    await waitFor(() =>
      expect(submittedIntent).toHaveBeenCalledWith({
        intent: 'update',
        payload: { id: 'lake', input: { starred: false } }
      })
    );
  }
};
export const LoadingSidebar: Story = { render: () => <PromptLibrarySidebar {...sidebar} isLoading /> };
export const EmptySidebar: Story = {
  globals: light,
  render: () => <PromptLibrarySidebar {...sidebar} items={[]} />
};
const dialog = {
  open: true,
  defaultName: savedPrompt.name,
  isSubmitting: false,
  onOpenChange: fn(),
  onSubmit: fn()
};
export const Rename: Story = {
  render: () => <RenamePromptDialog {...dialog} />,
  play: async ({ userEvent }) => {
    const body = within(document.body);
    const input = await body.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input);
    await expect(body.getByRole('button', { name: 'Rename' })).toBeDisabled();
    await userEvent.type(input, 'Dusk{Enter}');
    await expect(dialog.onSubmit).toHaveBeenCalledWith('Dusk');
  }
};
export const Renaming: Story = {
  globals: light,
  render: () => <RenamePromptDialog {...dialog} isSubmitting />
};
function ActionMount() {
  return <div ref={useWorkspaceToolbarActionsMount()} />;
}
const actionFrame: import('@storybook/react').Decorator = (Story) => (
  <WorkspaceToolbarActionsProvider>
    <ActionMount />
    <Story />
  </WorkspaceToolbarActionsProvider>
);
const actions = { canGenerate: true, isGenerating: false, hasSelection: false, onGenerate: fn() };
export const Ready: Story = {
  decorators: [actionFrame],
  render: () => <PromptWorkspaceActions {...actions} status="ready" />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: /generate/i }));
    await expect(actions.onGenerate).toHaveBeenCalled();
  }
};
export const Busy: Story = {
  decorators: [actionFrame],
  globals: light,
  render: () => <PromptWorkspaceActions {...actions} status="generating" isGenerating />
};
export const Credits: Story = {
  render: () => <HuggingFaceCreditsIndicator credits={mockGenerationCreditsAvailable} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Hugging Face credits/ }));
    await waitFor(() => expect(within(document.body).getByText(/demo-user/)).toBeVisible());
  }
};
export const PermissionRequired: Story = {
  globals: light,
  render: () => <HuggingFaceCreditsIndicator credits={mockGenerationCreditsPermissionRequired} />
};
export const ImportStarred: Story = {
  render: () => <StarredPromptImportPopover sketchId="demo" sourceImages={[]} onImport={fn()} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Import starred prompt' }));
    await waitFor(() => expect(within(document.body).getByText(savedPrompt.name)).toBeVisible());
  }
};
export const Unsaved: Story = {
  globals: light,
  render: () => <StarredPromptImportPopover sketchId={undefined} sourceImages={[]} onImport={fn()} />
};
export const Unavailable: Story = { render: () => <GenerationUnavailable /> };
export const Workspace: Story = {
  render: () => (
    <PromptWorkspace mode="list" catalog={mockGenerationCatalogConfigured} items={items} staging={false} />
  )
};
export const Detail: Story = {
  globals: light,
  render: () => (
    <PromptWorkspace
      mode="detail"
      promptId="lake"
      catalog={mockGenerationCatalogUnconfigured}
      items={items}
      staging={false}
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Image generation is unavailable/)).toBeVisible();
  }
};
