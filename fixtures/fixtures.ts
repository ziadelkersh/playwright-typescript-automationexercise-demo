import { expect, test as base } from '@playwright/test';
import { ApiClient } from '../api/ApiClient';
import type { AccountPayload } from '../api/types';
import cartData from '../data/products.json';
import registrationData from '../data/registration.json';
import { AccountDeletedPage } from '../pages/AccountDeletedPage';
import { CartPage } from '../pages/CartPage';
import { CheckoutPage } from '../pages/CheckoutPage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { OrderPlacedPage } from '../pages/OrderPlacedPage';
import { PaymentPage } from '../pages/PaymentPage';
import { ProductDetailsPage } from '../pages/ProductDetailsPage';
import { ProductsPage } from '../pages/ProductsPage';
import { SignupPage, type RegistrationData } from '../pages/SignupPage';
import { blockAdTraffic } from '../utils/ads';
import { uniqueEmail } from '../utils/email';
import { env } from '../utils/env';
import { formatRupees, parseRupees, sumAmounts } from '../utils/money';

/** An account that exists on the site for the duration of one test. */
export interface TestAccount extends RegistrationData {
  name: string;
  email: string;
}

/** One cart line with the numbers the UI should show for it. */
export interface CartLine {
  id: number;
  name: string;
  price: string;
  quantity: number;
  lineTotal: string;
}

export interface CartFixture {
  user: TestAccount;
  items: CartLine[];
  /** Expected grand total in whole rupees. */
  total: number;
}

type PageFixtures = {
  homePage: HomePage;
  loginPage: LoginPage;
  signupPage: SignupPage;
  productsPage: ProductsPage;
  productDetailsPage: ProductDetailsPage;
  cartPage: CartPage;
  checkoutPage: CheckoutPage;
  paymentPage: PaymentPage;
  orderPlacedPage: OrderPlacedPage;
  accountDeletedPage: AccountDeletedPage;
};

type ApiFixtures = {
  apiClient: ApiClient;
};

type AccountFixtures = {
  /** Auto: aborts ad/tracker traffic once per browser context. */
  adBlocker: void;
  /** Auto: deletes any account a test registered through the UI. */
  accountTracker: AccountTracker;
  /** Created through the API, deleted through the API. */
  registeredUser: TestAccount;
  /** registeredUser, plus a real UI login so the session cookie is genuine. */
  loggedInUser: TestAccount;
  /** loggedInUser, plus the configured products sitting in the cart. */
  cartWithItems: CartFixture;
};

export type Fixtures = PageFixtures & ApiFixtures & AccountFixtures;

/**
 * Remembers accounts that a test created through the UI, so they can be deleted
 * even when the test fails halfway.
 *
 * Why not delete at the end of the test body: a failing assertion would skip the
 * cleanup and leave a real account behind on the demo site forever. A fixture
 * teardown runs either way.
 */
export class AccountTracker {
  private readonly accounts: Array<{ email: string; password: string }> = [];

  constructor(private readonly api: ApiClient) {}

  track(email: string, password: string): void {
    this.accounts.push({ email, password });
  }

  async deleteAll(): Promise<void> {
    for (const account of this.accounts) {
      const response = await this.api.deleteAccount(account.email, account.password);
      // 404 means an earlier step already removed it; anything else is a real leak.
      if (response.body.responseCode !== 200 && response.body.responseCode !== 404) {
        throw new Error(
          `Cleanup failed for ${account.email}: responseCode ${response.body.responseCode} ${response.body.message ?? ''}`,
        );
      }
    }
  }
}

/** Maps UI field names to the API's own field names - the only place that mapping lives. */
export function toAccountPayload(account: TestAccount): AccountPayload {
  return {
    name: account.name,
    email: account.email,
    password: account.password,
    title: account.title,
    birth_date: account.birthDay,
    birth_month: account.birthMonth,
    birth_year: account.birthYear,
    firstname: account.firstName,
    lastname: account.lastName,
    company: account.company,
    address1: account.address1,
    address2: account.address2,
    country: account.country,
    zipcode: account.zipcode,
    state: account.state,
    city: account.city,
    mobile_number: account.mobileNumber,
  };
}

/**
 * A fresh identity from the brief's data table: the same person, a unique email.
 * Only the email has to be unique on the site, so the rest of the record stays
 * exactly as the exercise specifies and the assertions stay readable.
 */
export function buildTestAccount(): TestAccount {
  return {
    ...(registrationData as RegistrationData),
    name: registrationData.name,
    email: uniqueEmail(),
  };
}

export const test = base.extend<Fixtures>({
  // ---------------------------------------------------------------- browser
  adBlocker: [
    async ({ context }, use) => {
      if (env.blockAds) {
        await blockAdTraffic(context);
      }
      await use();
    },
    { auto: true },
  ],

  // -------------------------------------------------------------------- api
  apiClient: async ({ playwright }, use) => {
    // A dedicated request context, not the browser's cookies: API checks must be
    // independent of whatever session the UI test happens to hold, otherwise a
    // passing API test could be riding on a logged-in browser by accident.
    const context = await playwright.request.newContext({
      baseURL: env.apiBaseURL,
      failOnStatusCode: false,
    });
    await use(new ApiClient(context, env.apiBaseURL));
    await context.dispose();
  },

  accountTracker: async ({ apiClient }, use) => {
    const tracker = new AccountTracker(apiClient);
    await use(tracker);
    await tracker.deleteAll();
  },

  registeredUser: async ({ apiClient }, use) => {
    const account = buildTestAccount();
    const response = await apiClient.createAccount(toAccountPayload(account));
    expect(
      response.body.responseCode,
      `createAccount for ${account.email} failed: ${JSON.stringify(response.body)}`,
    ).toBe(201);

    await use(account);

    const cleanup = await apiClient.deleteAccount(account.email, account.password);
    expect([200, 404], `deleteAccount cleanup for ${account.email}`).toContain(cleanup.body.responseCode);
  },

  loggedInUser: async ({ registeredUser, loginPage, homePage }, use) => {
    // A real UI login on purpose: the checkout and cart screens are rendered from
    // the session cookie, so the session has to be created the way a user does.
    await loginPage.openLogin();
    await loginPage.login(registeredUser.email, registeredUser.password);
    await homePage.expectLoggedInAs(registeredUser.name);
    await use(registeredUser);
  },

  cartWithItems: async ({ loggedInUser, productsPage, productDetailsPage, cartPage }, use) => {
    const items: CartLine[] = [];

    for (const item of cartData.cartItems) {
      if (item.addedFrom === 'listing') {
        await productsPage.openProducts();
        await productsPage.addToCart(item.id);
        await productsPage.continueShopping();
      } else {
        // The details page is the only screen with a quantity field, so the
        // multi-quantity line is added from there.
        await productDetailsPage.openProduct(item.id);
        await productDetailsPage.expectProduct(item.name, item.price);
        await productDetailsPage.setQuantity(item.quantity);
        await productDetailsPage.addToCart();
      }

      items.push({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        lineTotal: formatRupees(parseRupees(item.price) * item.quantity),
      });
    }

    const total = sumAmounts(items.map((item) => parseRupees(item.lineTotal)));
    await cartPage.openCart();

    await use({ user: loggedInUser, items, total });
  },

  // ------------------------------------------------------------------ pages
  homePage: async ({ page }, use) => use(new HomePage(page)),
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  signupPage: async ({ page }, use) => use(new SignupPage(page)),
  productsPage: async ({ page }, use) => use(new ProductsPage(page)),
  productDetailsPage: async ({ page }, use) => use(new ProductDetailsPage(page)),
  cartPage: async ({ page }, use) => use(new CartPage(page)),
  checkoutPage: async ({ page }, use) => use(new CheckoutPage(page)),
  paymentPage: async ({ page }, use) => use(new PaymentPage(page)),
  orderPlacedPage: async ({ page }, use) => use(new OrderPlacedPage(page)),
  accountDeletedPage: async ({ page }, use) => use(new AccountDeletedPage(page)),
});

export { expect } from '@playwright/test';
