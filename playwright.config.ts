import { defineConfig, devices } from '@playwright/test';

const API = process.env.API_BASE ?? 'http://127.0.0.1:3000';
const WEB = process.env.WEB_BASE ?? 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: WEB,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER
    ? undefined
    : [
        {
          command: 'npm run start:api:ci',
          url: `${API}/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
        {
          command: 'npm run dev -w @connected-care/web',
          url: WEB,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { ...process.env, VITE_PROXY_TARGET: API },
        },
      ],
});
