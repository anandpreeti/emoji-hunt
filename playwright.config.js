import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:5174' },
  // WebKit segfaults on this macOS (Darwin 25) with Playwright 1.65, so emulate the
  // iPhone 14 screen + touch in Chromium. Real Safari = the phone itself.
  projects: [{ name: 'iphone', use: { ...devices['iPhone 14'], browserName: 'chromium' } }],
  webServer: {
    command: 'npx serve site -l 5174',
    url: 'http://localhost:5174',
    reuseExistingServer: true,
  },
});
