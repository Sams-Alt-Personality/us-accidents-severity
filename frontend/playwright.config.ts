import { defineConfig } from '@playwright/test';

// The stack must already be running: docker compose up -d --build --wait
export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env['CI'],
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env['APP_URL'] ?? 'http://localhost:4200',
    channel: process.env['PW_CHANNEL'],
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
