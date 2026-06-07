import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'storybook-toolbar.spec.ts',
  fullyParallel: true,
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:6006',
    trace: 'on-first-retry'
  }
});
