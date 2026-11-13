import type { Preview } from '@storybook/react-vite';
import { TooltipProvider } from '../src/components/ui/tooltip';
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
          'Rolls',
          'Sketches',
          'Templates',
          'Sidebar',
          ['Overview', 'Design Types', 'Fields', 'Shell'],
          'UI'
        ]
      }
    }
  },
  decorators: [
    (Story) => (
      <TooltipProvider delayDuration={300}>
        <div className="dark min-h-screen bg-background p-6 text-foreground">
          <Story />
        </div>
      </TooltipProvider>
    )
  ]
};

export default preview;
