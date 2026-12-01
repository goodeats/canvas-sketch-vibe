import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const artDb = join(mkdtempSync(join(tmpdir(), 'pw-art-')), 'art.sqlite');
const rollsDbPath = join(tmpdir(), 'canvas-sketch-vibe-playwright', 'art.sqlite');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  snapshotPathTemplate: '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}-{platform}{ext}',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry'
  },
  projects: [
    { name: 'app', testIgnore: ['**/visual.spec.ts', '**/roll-threads.spec.ts', '**/lab.spec.ts'] },
    { name: 'visual', testMatch: '**/visual.spec.ts', dependencies: ['app'] },
    { name: 'threads', testMatch: '**/roll-threads.spec.ts', dependencies: ['visual'] },
    { name: 'lab', testMatch: '**/lab.spec.ts', dependencies: ['threads'] }
  ],
  webServer: [
    {
      command: 'node --import tsx e2e/seed-rolls.ts && npm run dev',
      url: 'http://localhost:5173',
      env: {
        ...process.env,
        ART_DB_PATH: rollsDbPath,
        // Dev entry throws without these; e2e only needs hydration, not real capture.
        VITE_PUBLIC_POSTHOG_PROJECT_TOKEN:
          process.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN ?? 'phc_e2e_dummy',
        VITE_PUBLIC_POSTHOG_HOST:
          process.env.VITE_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com'
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      // Production mode mounts the React Router build (auth routes under `_auth`).
      command: 'node --import tsx server/index.ts',
      url: 'http://localhost:3101/healthz',
      env: {
        NODE_ENV: 'production',
        PORT: '3101',
        APP_ORIGIN: 'http://localhost:3101',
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
