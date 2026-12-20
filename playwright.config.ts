import { defineConfig, devices } from '@playwright/test';
import { env } from './utils/env';

/**
 * Two projects, split by layer rather than by browser:
 *  - `api` hits the REST endpoints and needs no browser at all, so it stays fast
 *    and can run on its own (`npm run test:api`);
 *  - `ui` drives Chromium through the same fixtures and page objects the specs use.
 *
 * Splitting this way means `npx playwright test --project=api` is a real API
 * suite, not a browser suite that happens to call fetch.
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Two retries on CI: the suite runs against a live public site, and a slow
  // search page or an ad interstitial occasionally hides a heading on the first
  // attempt. A real regression still fails all three attempts.
  retries: process.env.CI ? 2 : 0,
  // Capped by default: the demo site is shared with other candidates, and high
  // parallelism there produces dropped connections rather than faster runs.
  // Override with WORKERS.
  workers: env.workers ?? 2,
  timeout: env.testTimeoutMs,
  expect: { timeout: env.expectTimeoutMs },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  outputDir: 'test-results/artifacts',
  use: {
    baseURL: env.baseURL,
    headless: env.headless,
    // Only set when BROWSER_CHANNEL names an installed browser; otherwise Playwright
    // uses its own downloaded Chromium.
    ...(env.browserChannel ? { channel: env.browserChannel } : {}),
    // The site ships its own `data-qa` hooks, so Playwright's test-id locator uses
    // them instead of us inventing a selector convention it does not have.
    testIdAttribute: 'data-qa',
    actionTimeout: env.actionTimeoutMs,
    navigationTimeout: env.navigationTimeoutMs,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: env.video,
    launchOptions: { slowMo: env.slowMoMs },
  },
  projects: [
    {
      name: 'api',
      testDir: './tests/api',
      use: { baseURL: env.apiBaseURL },
    },
    {
      name: 'ui',
      testDir: './tests/ui',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
});
