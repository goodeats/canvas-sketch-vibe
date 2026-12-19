import type { Preview } from '@storybook/react-vite';
import { HotkeysProvider } from '@tanstack/react-hotkeys';
import type { ThemeChoice } from '../shared/theme';
import { ThemeProvider } from '../src/components/theme-provider';
import { TooltipProvider } from '../src/components/ui/tooltip';
import { appHotkeys } from '../src/features/lab/lab-hotkeys';
import '../src/styles.css';

function themeFromGlobals(value: unknown): ThemeChoice {
  return value === 'light' ? 'light' : 'dark';
}

const preview: Preview = {
  globalTypes: {
    theme: {
      description: 'Color theme',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: [
          { value: 'light', icon: 'sun', title: 'Light' },
          { value: 'dark', icon: 'moon', title: 'Dark' }
        ],
        dynamicTitle: true
      }
    }
  },
  initialGlobals: {
    theme: 'dark'
  },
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
    (Story, context) => {
      const theme = themeFromGlobals(context.globals.theme);
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', theme === 'dark');
        document.documentElement.classList.toggle('light', theme === 'light');
        document.documentElement.dataset.theme = theme;
      }
      return (
        <ThemeProvider key={theme} theme={theme}>
          <TooltipProvider>
            <HotkeysProvider appHotkeys={appHotkeys}>
              <div className="min-h-dvh bg-background p-6 text-foreground">
                <Story />
              </div>
            </HotkeysProvider>
          </TooltipProvider>
        </ThemeProvider>
      );
    }
  ]
};

export default preview;
