import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: [
    '../src/components/sidebar/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/components/ui/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/editor/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/generation/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/features/sketches/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../src/registry/radix-nova/blocks/sketch-workspace/**/*.stories.@(js|jsx|mjs|ts|tsx)'
  ],
  addons: [
    '@chromatic-com/storybook',
    '@storybook/addon-vitest',
    '@storybook/addon-a11y',
    '@storybook/addon-docs',
    '@storybook/addon-mcp'
  ],
  framework: '@storybook/react-vite'
};
export default config;
