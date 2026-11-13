import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.ts',
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:5174',
    viewport: { width: 1440, height: 1000 },
    locale: 'fr-FR',
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROME_PATH ||
        (process.platform === 'linux' ? '/usr/bin/google-chrome' : undefined),
      args: ['--no-sandbox'],
    },
  },
  webServer: {
    command: 'npm run dev -- --port 5174',
    url: 'http://127.0.0.1:5174',
    reuseExistingServer: false,
    env: {
      CAISSE_DB_PATH:
        process.env.CAISSE_TEST_DB ||
        join(mkdtempSync(join(tmpdir(), 'langle49-e2e-')), 'test.sqlite'),
    },
    timeout: 30000,
  },
  reporter: 'list',
});
