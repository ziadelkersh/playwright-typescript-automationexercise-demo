import registration from '../../data/registration.json';
import { expect, test, type TestAccount } from '../../fixtures/fixtures';
import type { RegistrationData } from '../../pages/SignupPage';
import { uniqueEmail, uniqueName } from '../../utils/email';

/**
 * Scenario 1 - register a new customer.
 *
 * Coverage: the UI creates the account, the confirmation screen proves it, the
 * header proves the session, and the API proves the account really exists with
 * the data that was typed. The last step matters: a success banner can be shown
 * by a page that never persisted anything.
 */
test.describe('Registration', () => {
  test('creates a new customer and the account is readable through the API', async ({
    loginPage,
    signupPage,
    homePage,
    apiClient,
    accountTracker,
  }) => {
    // The person is the brief's data-table record; only the email has to be new.
    const account: TestAccount = {
      ...(registration as RegistrationData),
      name: registration.name,
      email: uniqueEmail(),
    };

    // Tracked before the first click: if an assertion below fails, the account is
    // still deleted in the fixture teardown.
    accountTracker.track(account.email, account.password);

    await loginPage.openLogin();
    await loginPage.expectLoaded();
    await loginPage.startSignup(account.name, account.email);

    await signupPage.expectLoaded();
    await signupPage.expectPrefilledIdentity(account.name, account.email);
    await signupPage.fillAccountInformation(account);
    await signupPage.submit();

    await signupPage.expectAccountCreated();

    // The confirmation screen still renders the logged-out header, so the session
    // is asserted where the site actually shows it: after continuing to the home page.
    await signupPage.continueToHome();
    await homePage.expectLoggedInAs(account.name);

    // Business validation through the API: the account exists with the typed data.
    const detail = await apiClient.getUserDetailByEmail(account.email);
    expect(detail.httpStatus, 'getUserDetailByEmail HTTP status').toBe(200);
    expect(detail.body.responseCode, 'getUserDetailByEmail responseCode').toBe(200);
    expect(detail.body.user).toMatchObject({
      name: account.name,
      email: account.email,
      first_name: account.firstName,
      last_name: account.lastName,
      company: account.company,
      address1: account.address1,
      address2: account.address2,
      city: account.city,
      state: account.state,
      zipcode: account.zipcode,
      country: account.country,
      birth_day: account.birthDay,
      birth_month: account.birthMonth,
      birth_year: account.birthYear,
    });
  });

  test('refuses to sign up an email that already has an account', async ({ loginPage, signupPage, registeredUser }) => {
    await loginPage.openLogin();
    await loginPage.startSignup(uniqueName('Duplicate'), registeredUser.email);

    // The site answers on the same screen with an inline error and never reaches
    // the account form.
    await loginPage.expectSignupRejected('Email Address already exist!');
    await expect(signupPage.accountFormHeading).toHaveCount(0);
  });
});
