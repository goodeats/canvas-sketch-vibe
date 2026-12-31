import type { Meta, StoryObj } from '@storybook/react';
import { useRef, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { SketchDocumentMenu } from '@/registry/radix-nova/blocks/sketch-workspace/components/sketch-document-menu';
import { editorFormDecorator } from '../stories/decorators';
import { mockSelectedSketch, noopHandlers, toolbarDefaults } from '../stories/fixtures';
import type { EditorActionRenderContext } from './editor-action-registry';
import { SketchEditorActions } from './sketch-editor-actions';
import { SketchMetadataPopover } from './sketch-metadata-popover';

const baseContext: EditorActionRenderContext = {
  ...toolbarDefaults,
  handlers: noopHandlers,
  isPersisted: false,
  selectedSketch: null
};

const meta = {
  title: 'Editor/Toolbar',
  component: SketchEditorActions,
  decorators: [editorFormDecorator],
  parameters: {
    layout: 'centered'
  },
  render: ({ ctx }: { ctx: EditorActionRenderContext }) => (
    <div className="flex items-center gap-2">
      <SketchMetadataPopover />
      <SketchEditorActions ctx={ctx} />
    </div>
  ),
  args: {
    ctx: baseContext
  }
} satisfies Meta<{ ctx: EditorActionRenderContext }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unsaved: Story = {
  args: {
    ctx: baseContext
  }
};

export const Persisted: Story = {
  args: {
    ctx: {
      ...baseContext,
      isPersisted: true,
      selectedSketch: mockSelectedSketch
    }
  }
};

export const Saving: Story = {
  args: {
    ctx: {
      ...baseContext,
      isPersisted: true,
      isSaving: true,
      selectedSketch: mockSelectedSketch
    }
  }
};

export const Creating: Story = {
  args: {
    ctx: {
      ...baseContext,
      isCreating: true
    }
  }
};

export const SubmitDisabled: Story = {
  name: 'Submit disabled',
  args: {
    ctx: {
      ...baseContext,
      isPersisted: true,
      isSubmitDisabled: true,
      selectedSketch: mockSelectedSketch
    }
  }
};

export const Renaming: Story = {
  args: {
    ctx: {
      ...baseContext,
      isPersisted: true,
      isRenaming: true,
      selectedSketch: mockSelectedSketch
    }
  }
};

export const Duplicating: Story = {
  args: {
    ctx: {
      ...baseContext,
      isPersisted: true,
      isDuplicating: true,
      selectedSketch: mockSelectedSketch
    }
  }
};

function DropdownMetadataPopover() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex items-center gap-2">
      <SketchDocumentMenu ctx={baseContext} triggerRef={triggerRef} onOpenMetadata={() => setOpen(true)} />
      <SketchMetadataPopover open={open} onOpenChange={setOpen} showTrigger={false} anchorRef={triggerRef} />
    </div>
  );
}

export const MetadataPopover: Story = {
  name: 'Metadata popover from direct trigger',
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const documentBody = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole('button', { name: 'Edit sketch metadata' });

    await userEvent.click(trigger);
    const dialog = await documentBody.findByRole('dialog');
    await waitFor(() => {
      const rect = dialog.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.top).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
      expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
    });
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Story sketch');
    await expect(name).toHaveValue('Story sketch');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(documentBody.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  }
};

export const DropdownMetadata: Story = {
  name: 'Metadata popover from Sketch menu',
  render: () => <DropdownMetadataPopover />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const documentBody = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole('button', { name: 'Sketch' });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await userEvent.click(trigger);
      await userEvent.click(await documentBody.findByRole('menuitem', { name: 'Metadata & mode' }));
      const dialog = await documentBody.findByRole('dialog');
      await waitFor(() => {
        const rect = dialog.getBoundingClientRect();
        expect(rect.left).toBeGreaterThanOrEqual(0);
        expect(rect.top).toBeGreaterThanOrEqual(0);
        expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
        expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
      });
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(documentBody.queryByRole('dialog')).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
    }
  }
};
