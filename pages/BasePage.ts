import { expect, type Locator, type Page } from '@playwright/test';
import { dismissAdOverlays } from '../utils/ads';

/**
 * Everything every screen shares: navigation, the site header and the session
 * actions that live in it.
 *
 * Why a base page: the header is identical on all eleven screens, so without it
 * "logged in as" / "logout" / "delete account" would be duplicated in every page
 * object and drift apart. Page objects extend this and add only what is unique
 * to their screen.
 *
 * Convention used by every page object in this project:
 *  - locators are private getters, declared once, named after what the user sees;
 *  - public methods describe intent (login, searchFor, removeProduct), never
 *    mechanics (clickButton);
 *  - methods that only change state return `this` so a flow can be chained.
 */
export abstract class BasePage {
  /**
   * Public on purpose: page objects are constructed by the fixtures with the test's
   * page, and a protected constructor would force every subclass to redeclare one.
   */
  constructor(protected readonly page: Page) {}

  /** The site's own header block, used to scope navigation locators. */
  protected get header(): Locator {
    return this.page.locator('header#header');
  }

  get loggedInAs(): Locator {
    return this.header.getByText(/Logged in as/);
  }

  get logoutLink(): Locator {
    return this.header.getByRole('link', { name: 'Logout' });
  }

  get deleteAccountLink(): Locator {
    return this.header.getByRole('link', { name: 'Delete Account' });
  }

  get cartLink(): Locator {
    return this.header.getByRole('link', { name: 'Cart', exact: true });
  }

  get signupLoginLink(): Locator {
    return this.header.getByRole('link', { name: 'Signup / Login' });
  }

  /**
   * Opens a path and waits for the HTML document only.
   *
   * Why 'domcontentloaded' and not 'networkidle': this site keeps an AdSense
   * iframe and analytics beacons open, so networkidle either never settles or
   * waits for the 30 second timeout. Waiting for the document plus explicit
   * element assertions is both faster and honest about what we depend on.
   */
  async open(path = '/'): Promise<this> {
    await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    await dismissAdOverlays(this.page);
    return this;
  }

  async openHome(): Promise<this> {
    return this.open('/');
  }

  async openProducts(): Promise<this> {
    return this.open('/products');
  }

  async openCart(): Promise<this> {
    return this.open('/view_cart');
  }

  /** Header-driven navigation, as a user would do it (distinct from typing a URL). */
  async goToLoginPage(): Promise<void> {
    await this.signupLoginLink.click();
    await expect(this.page).toHaveURL(/\/login/);
  }

  /** Current URL, for tests that need to assert on the address bar. */
  get currentUrl(): string {
    return this.page.url();
  }

  async expectUrl(pattern: RegExp): Promise<void> {
    await expect(this.page).toHaveURL(pattern);
  }

  /** Header state is the site's only reliable "who am I" signal. */
  async expectLoggedInAs(name: string): Promise<void> {
    await expect(this.loggedInAs).toContainText(name);
    await expect(this.logoutLink).toBeVisible();
  }

  async expectLoggedOut(): Promise<void> {
    await expect(this.logoutLink).toHaveCount(0);
    await expect(this.signupLoginLink).toBeVisible();
  }

  async logout(): Promise<void> {
    await this.logoutLink.click();
    // /logout renders the login screen, so wait for that screen, not for a URL guess.
    await expect(this.signupLoginLink).toBeVisible();
  }

  async goToCart(): Promise<void> {
    await this.cartLink.click();
    await expect(this.page).toHaveURL(/\/view_cart/);
  }

  async goToProducts(): Promise<void> {
    await this.header.getByRole('link', { name: 'Products' }).click();
    await expect(this.page).toHaveURL(/\/products/);
  }
}
