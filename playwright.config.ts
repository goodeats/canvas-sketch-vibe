import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry'
  },
  webServer: [
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      command: 'node --import tsx server/index.ts',
      url: 'http://localhost:3101/healthz',
      env: { PORT: '3101', ACCESS_PIN: '2468' },
      reuseExistingServer: false,
      timeout: 60_000
    }
  ]
});
