import 'dotenv/config';

/**
 * Single source of truth for configuration.
 *
 * Why this exists: a spec that reads process.env directly cannot be typed, cannot
 * be defaulted in one place, and fails with "undefined" in a confusing place.
 * Everything here is optional with a working default, so `git clone && npm ci &&
 * npx playwright test` works with no .env file, while CI can override any value.
 */
function readString(name: string, fallback: string): string {
  const raw = process.env[name];
  return raw === undefined || raw.trim() === '' ? fallback : raw.trim();
}

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Environment variable ${name} must be a number, received "${raw}"`);
  }
  return value;
}

function readBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const normalised = raw.trim().toLowerCase();
  if (['true', '1', 'yes'].includes(normalised)) return true;
  if (['false', '0', 'no'].includes(normalised)) return false;
  throw new Error(`Environment variable ${name} must be true/false, received "${raw}"`);
}

// The modes Playwright accepts for `video`, named here so a typo in .env fails with
// a clear message instead of a type error inside the config.
type RecordingMode = 'off' | 'on' | 'retain-on-failure' | 'on-first-retry';

const RECORDING_MODES: RecordingMode[] = ['off', 'on', 'retain-on-failure', 'on-first-retry'];

function readRecordingMode(name: string, fallback: RecordingMode): RecordingMode {
  const value = readString(name, fallback);
  if (!(RECORDING_MODES as string[]).includes(value)) {
    throw new Error(`Environment variable ${name} must be one of ${RECORDING_MODES.join(', ')}, received "${value}"`);
  }
  return value as RecordingMode;
}

const baseURL = readString('BASE_URL', 'https://automationexercise.com');

export const env = {
  baseURL,
  apiBaseURL: readString('API_BASE_URL', baseURL),
  headless: readBoolean('HEADLESS', true),
  // Empty means "drive the Chromium that Playwright downloaded" - the default on CI.
  // Set it to a Chromium already installed on the machine (chrome, msedge) when the
  // Playwright browser download is blocked, e.g. on a locked-down work laptop.
  browserChannel: readString('BROWSER_CHANNEL', ''),
  testTimeoutMs: readNumber('TEST_TIMEOUT_MS', 60_000),
  expectTimeoutMs: readNumber('EXPECT_TIMEOUT_MS', 10_000),
  actionTimeoutMs: readNumber('ACTION_TIMEOUT_MS', 15_000),
  navigationTimeoutMs: readNumber('NAVIGATION_TIMEOUT_MS', 30_000),
  slowMoMs: readNumber('SLOW_MO_MS', 0),
  // Failure evidence: video is kept only for failing tests. Set VIDEO=off where the
  // recorder (ffmpeg) cannot be installed; screenshot and trace still cover the failure.
  video: readRecordingMode('VIDEO', 'retain-on-failure'),
  workers: process.env.WORKERS ? readNumber('WORKERS', 2) : undefined,
  blockAds: readBoolean('BLOCK_ADS', true),
  testEmailPrefix: readString('TEST_EMAIL_PREFIX', 'qa.ziad'),
  testEmailDomain: readString('TEST_EMAIL_DOMAIN', 'example.com'),
} as const;

// Fail fast and loudly: a typo in BASE_URL would otherwise surface as a 30 second
// navigation timeout in every single test, which hides the real cause.
for (const [name, value] of [
  ['BASE_URL', env.baseURL],
  ['API_BASE_URL', env.apiBaseURL],
] as const) {
  try {
    new URL(value);
  } catch {
    throw new Error(`${name} is not a valid absolute URL: "${value}"`);
  }
}
