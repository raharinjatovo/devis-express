import { defineConfig, devices } from '@playwright/test';

const canal = process.env['E2E_CANAL'];
const navigateur = canal ? { channel: canal } : {};

export default defineConfig({
  testDir: 'e2e', timeout: 40_000, workers: 2, reporter: 'list',
  expect: { timeout: 8_000 },
  use: { actionTimeout: 8_000, baseURL: process.env['E2E_URL'] ?? 'http://localhost:8096', trace: 'retain-on-failure', ...navigateur },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'], ...navigateur } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 }, ...navigateur } },
  ],
});
