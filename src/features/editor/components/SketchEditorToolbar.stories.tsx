import type { Meta, StoryObj } from '@storybook/react';
import { SketchEditorToolbar } from './SketchEditorToolbar';
import { editorFormDecorator } from '../stories/decorators';
import { mockSelectedSketch, noopHandlers, toolbarDefaults } from '../stories/fixtures';

const meta = {
  title: 'Editor/Toolbar',
  component: SketchEditorToolbar,
  decorators: [editorFormDecorator],
  parameters: {
    layout: 'centered'
  },
  args: {
    ...toolbarDefaults,
    handlers: noopHandlers,
    selectedSketch: null
  }
} satisfies Meta<typeof SketchEditorToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unsaved: Story = {
  args: {
    displayName: 'Sketch 2025-05-31 #3',
    isPersisted: false,
    selectedSketch: null
  }
};

export const Persisted: Story = {
  args: {
    displayName: mockSelectedSketch.name,
    isPersisted: true,
    selectedSketch: mockSelectedSketch
  }
};

export const Saving: Story = {
  args: {
    displayName: mockSelectedSketch.name,
    isPersisted: true,
    isSaving: true,
    selectedSketch: mockSelectedSketch
  }
};

export const Creating: Story = {
  args: {
    displayName: 'Sketch 2025-05-31 #4',
    isPersisted: false,
    isCreating: true,
    selectedSketch: null
  }
};

export const SubmitDisabled: Story = {
  name: 'Submit disabled',
  args: {
    displayName: mockSelectedSketch.name,
    isPersisted: true,
    isSubmitDisabled: true,
    selectedSketch: mockSelectedSketch
  }
};

export const Renaming: Story = {
  args: {
    displayName: mockSelectedSketch.name,
    isPersisted: true,
    isRenaming: true,
    selectedSketch: mockSelectedSketch
  }
};

export const Duplicating: Story = {
  args: {
    displayName: mockSelectedSketch.name,
    isPersisted: true,
    isDuplicating: true,
    selectedSketch: mockSelectedSketch
  }
};
