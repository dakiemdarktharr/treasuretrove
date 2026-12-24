import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://127.0.0.1:4310',
    channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge',
    headless: true,
    // The cabinet is only drawn in 3D on a real graphics chip.
    launchOptions: {
      args: process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : [],
    },
    viewport: { width: 1440, height: 960 },
    trace: 'retain-on-failure',
  },
  // Run `npm run build` first. Starts it with an empty in-memory database, never the real one.
  webServer: process.env.TEST_BASE_URL
    ? undefined
    : {
        command: 'npm run dev:memory -- start --port 4310',
        url: 'http://127.0.0.1:4310/',
        timeout: 60000,
      },
  reporter: 'list',
});
