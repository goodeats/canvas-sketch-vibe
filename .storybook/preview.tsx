import type { Preview } from '@storybook/react-vite';
import '../src/styles.css';

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i
      }
    },
    a11y: {
      test: 'todo'
    },
    options: {
      storySort: {
        order: [
          'Workspace',
          ['Toolbar', 'Prompt Toolbar', 'Toolbar Explorations'],
          'Editor',
          'Generation',
          'Sketches',
          'Sidebar',
          ['Overview', 'Design Types', 'Fields', 'Shell'],
          'UI'
        ]
      }
    }
  },
  decorators: [
    (Story) => (
      <div className="dark min-h-screen bg-background p-6 text-foreground">
        <Story />
      </div>
    )
  ]
};

export default preview;
