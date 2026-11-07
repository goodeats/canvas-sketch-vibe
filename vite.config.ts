/// <reference types="vitest/config" />
import path from 'node:path';
import { reactRouter } from '@react-router/dev/vite';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vite';

const dirname = import.meta.dirname;
const isVitest = Boolean(process.env.VITEST);
const isStorybook = process.argv.some((arg) => arg.includes('storybook'));
const useReactRouterPlugin = !isVitest && !isStorybook;

export default defineConfig({
  plugins: [tailwindcss(), useReactRouterPlugin ? reactRouter() : react()],
  resolve: {
    alias: {
      '@': path.resolve(dirname, './src'),
      '@app': path.resolve(dirname, './app'),
      '@features': path.resolve(dirname, './src/features'),
      '@shared': path.resolve(dirname, './shared')
    }
  },
  ssr: {
    // Combined-server SSR must not bundle the Node SDK; Express already inits it via instrument.ts.
    external: ['@sentry/node']
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: [
            'src/**/*.test.{ts,tsx}',
            'shared/**/*.test.ts',
            'server/**/*.test.ts',
            'scripts/**/*.test.mjs'
          ]
        }
      },
      {
        extends: true,
        plugins: [
          storybookTest({
            configDir: path.join(dirname, '.storybook')
          })
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium'
              }
            ]
          }
        }
      }
    ]
  }
});
