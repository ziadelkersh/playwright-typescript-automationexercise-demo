import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * /login holds two forms on one screen: "Login to your account" and
 * "New User Signup!". Both live here because they are one screen and one URL -
 * a page object per screen, not per form.
 */
export class LoginPage extends BasePage {
  static readonly path = '/login';

  private get loginForm(): Locator {
    return this.page.locator('form[action="/login"]');
  }

  private get signupForm(): Locator {
    return this.page.locator('form[action="/signup"]');
  }

  /**
   * The error paragraph is the only <p> inside each form. The site puts the
   * message in red text without a role or id, so this is the narrowest stable
   * anchor available; asserting the exact sentence keeps it honest.
   */
  get loginError(): Locator {
    return this.loginForm.locator('p');
  }

  get signupError(): Locator {
    return this.signupForm.locator('p');
  }

  async openLogin(): Promise<this> {
    await this.open(LoginPage.path);
    return this;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'Login to your account' })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: 'New User Signup!' })).toBeVisible();
  }

  async login(email: string, password: string): Promise<this> {
    await this.page.getByTestId('login-email').fill(email);
    await this.page.getByTestId('login-password').fill(password);
    await this.page.getByTestId('login-button').click();
    return this;
  }

  /**
   * A failed login re-renders /login with the message and the credentials still
   * filled in, so the assertion is on the message, not on a URL change.
   */
  async expectLoginRejected(message: string): Promise<void> {
    await expect(this.loginError).toHaveText(message);
    await expect(this.page).toHaveURL(/\/login/);
    await expect(this.logoutLink).toHaveCount(0);
  }

  async startSignup(name: string, email: string): Promise<this> {
    await this.page.getByTestId('signup-name').fill(name);
    await this.page.getByTestId('signup-email').fill(email);
    await this.page.getByTestId('signup-button').click();
    await this.page.waitForLoadState('domcontentloaded');
    return this;
  }

  async expectSignupRejected(message: string): Promise<void> {
    await expect(this.signupError).toHaveText(message);
  }
}
