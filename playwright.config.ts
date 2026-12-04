import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const e2eDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tantra-e2e-data-'));

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.002,
      animations: 'disabled',
    },
  },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Asia/Colombo',
    reducedMotion: 'reduce',
    trace: 'off',
  },
  webServer: {
    command: 'npm run build && npx tsx server.ts --port 4173 --host 127.0.0.1',
    url: 'http://127.0.0.1:4173/api/bootstrap',
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      TANTRA_DATA_DIR: e2eDataDir,
      TANTRA_PORT: '4173',
      PORT: '4173',
    },
  },
});
