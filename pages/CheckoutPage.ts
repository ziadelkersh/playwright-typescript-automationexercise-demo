import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import type { RegistrationData } from './SignupPage';

/**
 * /checkout - address review and order review.
 *
 * The two address blocks are rendered from the account the session belongs to, so
 * asserting them proves the right account is checking out (a real risk when tests
 * share a browser or a worker). The city/state/zip line is a single <li>, hence
 * the whitespace-tolerant assertions.
 */
export class CheckoutPage extends BasePage {
  static readonly path = '/checkout';

  get deliveryAddress(): Locator {
    return this.page.locator('#address_delivery');
  }

  get billingAddress(): Locator {
    return this.page.locator('#address_invoice');
  }

  get reviewRows(): Locator {
    return this.page.locator('#cart_info tbody tr[id^="product-"]');
  }

  /** The grand total row is the only one with "Total Amount" in it. */
  get totalAmount(): Locator {
    return this.page
      .locator('#cart_info tbody tr')
      .filter({ hasText: 'Total Amount' })
      .locator('.cart_total_price');
  }

  private get commentBox(): Locator {
    return this.page.locator('textarea[name="message"]');
  }

  async openCheckout(): Promise<this> {
    await this.open(CheckoutPage.path);
    return this;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'Address Details' })).toBeVisible();
    await expect(this.page.getByRole('heading', { name: 'Review Your Order' })).toBeVisible();
  }

  async expectAddresses(account: RegistrationData): Promise<void> {
    for (const block of [this.deliveryAddress, this.billingAddress]) {
      await expect(block).toContainText(`${account.title}. ${account.firstName} ${account.lastName}`);
      await expect(block).toContainText(account.company);
      await expect(block).toContainText(account.address1);
      await expect(block).toContainText(account.address2);
      await expect(block).toContainText(account.city);
      await expect(block).toContainText(account.state);
      await expect(block).toContainText(account.zipcode);
      await expect(block).toContainText(account.country);
      await expect(block).toContainText(account.mobileNumber);
    }
  }

  async expectReviewRow(expected: { name: string; price: string; quantity: number; lineTotal: string }): Promise<void> {
    const row = this.reviewRows.filter({ has: this.page.getByRole('link', { name: expected.name, exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row.locator('.cart_price p')).toHaveText(expected.price);
    await expect(row.locator('.cart_quantity button')).toHaveText(String(expected.quantity));
    await expect(row.locator('.cart_total .cart_total_price')).toHaveText(expected.lineTotal);
  }

  async expectTotal(amount: string): Promise<void> {
    await expect(this.totalAmount).toHaveText(amount);
  }

  async addOrderComment(comment: string): Promise<void> {
    await this.commentBox.fill(comment);
  }

  async placeOrder(): Promise<void> {
    await this.page.getByRole('link', { name: 'Place Order' }).click();
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.page).toHaveURL(/\/payment/);
  }
}
