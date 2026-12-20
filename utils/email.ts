import { env } from './env';

/**
 * Builds an email address that no other test - in this run or any earlier run -
 * can collide with.
 *
 * Why not a fixed address: automationexercise.com keeps accounts forever, so a
 * fixed email passes once and then fails with "Email Address already exist!".
 * Timestamp + random keeps parallel workers apart, and the prefix makes the
 * generated accounts recognisable in the site's own user table if they ever leak
 * past cleanup.
 */
export function uniqueEmail(prefix: string = env.testEmailPrefix): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}.${timestamp}.${random}@${env.testEmailDomain}`;
}

/**
 * Display name for the account. The site shows it back in the header
 * ("Logged in as <b>Name</b>"), so it doubles as a unique marker for assertions.
 */
export function uniqueName(base = 'QA Tester'): string {
  return `${base} ${Date.now().toString(36).slice(-5)}`;
}
