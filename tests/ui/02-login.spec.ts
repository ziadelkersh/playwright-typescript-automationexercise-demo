import loginCases from '../../data/login-cases.json';
import { expect, test } from '../../fixtures/fixtures';
import { uniqueEmail } from '../../utils/email';

/**
 * Scenario 2 - login behaviour: the positive row from the brief's login table plus
 * every invalid variation it lists.
 *
 * The three invalid rows must all produce the same sentence: the site deliberately
 * does not reveal whether an address exists. Asserting the exact text (not just
 * "an error appeared") is what makes the negative checks meaningful.
 */
interface LoginCase {
  caseId: string;
  description: string;
  emailSource: 'registered' | 'literal';
  email?: string;
  password: string;
  expectSuccess: boolean;
  expectedError?: string;
}

const cases = loginCases as LoginCase[];
const invalidCases = cases.filter((item) => !item.expectSuccess);

function emailFor(testCase: LoginCase, registeredEmail: string): string {
  if (testCase.emailSource === 'registered') return registeredEmail;
  if (!testCase.email) throw new Error(`Test data for ${testCase.caseId} needs an email`);
  return testCase.email;
}

test.describe('Login', () => {
  test('accepts the account created during registration', async ({ loginPage, homePage, registeredUser }) => {
    const validCase = cases.find((item) => item.caseId === 'valid-login');
    if (!validCase) throw new Error('Missing test data: valid-login');

    await loginPage.openLogin();
    await loginPage.login(registeredUser.email, validCase.password);

    // Landing on the home page with the name in the header is the success signal.
    await homePage.expectLoggedInAs(registeredUser.name);
    await loginPage.expectUrl(/automationexercise\.com\/?$/);
  });

  for (const invalidCase of invalidCases) {
    test(`rejects login: ${invalidCase.caseId}`, async ({ loginPage, registeredUser }) => {
      if (!invalidCase.expectedError) throw new Error(`Test data for ${invalidCase.caseId} needs expectedError`);

      await loginPage.openLogin();
      await loginPage.login(emailFor(invalidCase, registeredUser.email), invalidCase.password);

      await loginPage.expectLoginRejected(invalidCase.expectedError);
      // A rejected login must not establish a session.
      await loginPage.expectLoggedOut();
    });
  }

  test('reports the same message for every invalid variation (no account enumeration)', async ({
    loginPage,
    registeredUser,
  }) => {
    const messages = new Set<string>();

    for (const invalidCase of invalidCases) {
      await loginPage.openLogin();
      await loginPage.login(emailFor(invalidCase, registeredUser.email), invalidCase.password);
      if (!invalidCase.expectedError) continue;
      await loginPage.expectLoginRejected(invalidCase.expectedError);
      messages.add((await loginPage.loginError.textContent())?.trim() ?? '');
    }

    expect(messages.size, `distinct messages: ${[...messages].join(' / ')}`).toBe(1);
  });

  test('a rejected login leaves no session behind', async ({ loginPage }) => {
    const wrongPassword = invalidCases.find((item) => item.caseId === 'invalid-password')?.password;
    if (!wrongPassword) throw new Error('Missing test data: invalid-password');

    await loginPage.openLogin();
    await loginPage.login(uniqueEmail('unknown'), wrongPassword);
    await loginPage.expectLoggedOut();

    // Reloading proves nothing was set server-side by the rejected attempt.
    await loginPage.openLogin();
    await loginPage.expectLoggedOut();
  });
});
