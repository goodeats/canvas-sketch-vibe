import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: [
    '../src/components/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/components/layout/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/components/sidebar/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/components/ui/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/batches/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/editor/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/generation/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/home/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/lab/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/rolls/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/sketches/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/registry/radix-nova/blocks/sketch-workspace/**/*.stories.@(js|jsx|mjs|ts|tsx)'
  ],
  addons: [
    getAbsolutePath('@chromatic-com/storybook'),
    getAbsolutePath('@storybook/addon-vitest'),
    getAbsolutePath('@storybook/addon-a11y'),
    getAbsolutePath('@storybook/addon-docs'),
    getAbsolutePath('@storybook/addon-mcp')
  ],
  framework: getAbsolutePath('@storybook/react-vite')
};
export default config;

function getAbsolutePath(value: string): any {
  return dirname(fileURLToPath(import.meta.resolve(`${value}/package.json`)));
}
