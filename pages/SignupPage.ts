import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Account fields as the *UI* labels them. The API uses different names
 * (firstname, zipcode, birth_date...), which is why this type is separate from
 * api/types.ts AccountPayload instead of being reused with a mapping hack.
 */
export interface RegistrationData {
  title: string;
  password: string;
  birthDay: string;
  birthMonth: string;
  birthYear: string;
  firstName: string;
  lastName: string;
  company: string;
  address1: string;
  address2: string;
  country: string;
  state: string;
  city: string;
  zipcode: string;
  mobileNumber: string;
}

/**
 * /signup: the "Enter Account Information" screen that follows the signup form.
 *
 * The site pre-fills name and email from the previous step and disables the email
 * input, so this page object asserts that carry-over instead of retyping it - if
 * the carry-over ever breaks, the test says so at the right place.
 */
export class SignupPage extends BasePage {
  static readonly path = '/signup';

  private get nameInput(): Locator {
    return this.page.getByTestId('name');
  }

  private get emailInput(): Locator {
    return this.page.getByTestId('email');
  }

  private get passwordInput(): Locator {
    return this.page.getByTestId('password');
  }

  get accountFormHeading(): Locator {
    return this.page.getByRole('heading', { name: 'Enter Account Information' });
  }

  async expectLoaded(): Promise<void> {
    await expect(this.accountFormHeading).toBeVisible();
    await expect(this.page).toHaveURL(/\/signup/);
  }

  async expectPrefilledIdentity(name: string, email: string): Promise<void> {
    await expect(this.nameInput).toHaveValue(name);
    await expect(this.emailInput).toHaveValue(email);
    // The email field is disabled on purpose: the account's identity was fixed in
    // the previous step, and editing it here would silently create a second account.
    await expect(this.emailInput).toBeDisabled();
  }

  /**
   * Fills every field the site requires. The title radio is picked by its visible
   * label ("Mr." / "Mrs.") rather than by #id_gender1, so the locator survives a
   * markup reshuffle and reads like the user's action.
   */
  async fillAccountInformation(data: RegistrationData): Promise<this> {
    await this.page.getByRole('radio', { name: `${data.title}.` }).check();
    await this.passwordInput.fill(data.password);
    await this.page.getByTestId('days').selectOption(data.birthDay);
    await this.page.getByTestId('months').selectOption(data.birthMonth);
    await this.page.getByTestId('years').selectOption(data.birthYear);
    await this.page.getByTestId('first_name').fill(data.firstName);
    await this.page.getByTestId('last_name').fill(data.lastName);
    await this.page.getByTestId('company').fill(data.company);
    await this.page.getByTestId('address').fill(data.address1);
    await this.page.getByTestId('address2').fill(data.address2);
    await this.page.getByTestId('country').selectOption(data.country);
    await this.page.getByTestId('state').fill(data.state);
    await this.page.getByTestId('city').fill(data.city);
    await this.page.getByTestId('zipcode').fill(data.zipcode);
    await this.page.getByTestId('mobile_number').fill(data.mobileNumber);
    return this;
  }

  async submit(): Promise<void> {
    await this.page.getByTestId('create-account').click();
    await this.page.waitForLoadState('domcontentloaded');
  }

  async expectAccountCreated(): Promise<void> {
    await expect(this.page.getByTestId('account-created')).toHaveText('Account Created!');
    await expect(this.page.getByText('Congratulations! Your new account has been successfully created!')).toBeVisible();
    await expect(this.page).toHaveURL(/\/account_created/);
  }

  /**
   * The confirmation screen renders the header in its logged-out state even though
   * the session cookie is already set (observed on the live site), so "logged in"
   * is asserted after continuing to the home page, in the register spec.
   */
  async continueToHome(): Promise<void> {
    await this.page.getByTestId('continue-button').click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
