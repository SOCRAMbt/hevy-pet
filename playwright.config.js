import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3179', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'node test/e2e/server.js', url: 'http://localhost:3179/healthz', reuseExistingServer: false },
});
