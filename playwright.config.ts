import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: process.env.BASE_URL || 'http://localhost:4377' },
  webServer: process.env.BASE_URL ? undefined : { command: 'python3 -m http.server 4377 --directory dist', port: 4377, reuseExistingServer: false },
});
