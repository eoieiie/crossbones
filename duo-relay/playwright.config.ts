// DUO-34. Serves the production build with vite preview on port 5191 and runs the suite headless.
import { defineConfig, devices } from '@playwright/test';

const PORT = 5191;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // UIL-14: the recap links to Group Gate on its E2E port.
    command: `VITE_OTHER_APP_URL=http://127.0.0.1:5193 npm run build && npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
