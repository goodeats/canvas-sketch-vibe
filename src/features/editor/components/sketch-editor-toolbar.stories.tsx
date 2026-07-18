import type { Meta, StoryObj } from '@storybook/react';
import { SketchEditorActions } from './sketch-editor-actions';
import { SketchMetadataPopover } from './sketch-metadata-popover';
import type { EditorActionRenderContext } from './editor-action-registry';
import { editorFormDecorator } from '../stories/decorators';
import { mockSelectedSketch, noopHandlers, toolbarDefaults } from '../stories/fixtures';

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
