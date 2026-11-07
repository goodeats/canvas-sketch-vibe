import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const artDb = join(mkdtempSync(join(tmpdir(), 'pw-art-')), 'art.sqlite');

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
      env: {
        PORT: '3101',
        GITHUB_CLIENT_ID: 'test-client-id',
        GITHUB_CLIENT_SECRET: 'test-client-secret',
        ALLOWED_GITHUB_USER_ID: '3760184',
        SESSION_SECRET: 'playwright-session-secret',
        ART_DB_PATH: artDb
      },
      reuseExistingServer: false,
      timeout: 60_000
    }
  ]
});
