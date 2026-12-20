import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * /payment_done/:amount - the order confirmation.
 *
 * The amount is part of the URL and of the invoice link, which makes it the one
 * place where the server tells us what it charged. Comparing it with the total we
 * computed from the cart is a genuine end-to-end business assertion, not a
 * "page looks fine" check.
 */
export class OrderPlacedPage extends BasePage {
  get confirmationHeading(): Locator {
    return this.page.getByTestId('order-placed');
  }

  get invoiceLink(): Locator {
    return this.page.getByRole('link', { name: 'Download Invoice' });
  }

  async expectOrderPlaced(): Promise<void> {
    await expect(this.confirmationHeading).toHaveText('Order Placed!');
    await expect(this.page.getByText('Congratulations! Your order has been confirmed!')).toBeVisible();
    await expect(this.page).toHaveURL(/\/payment_done\/\d+$/);
  }

  /** The amount the site charged, read from the invoice link it generated. */
  async chargedAmount(): Promise<number> {
    const href = await this.invoiceLink.getAttribute('href');
    const match = /\/(\d+)$/.exec(href ?? '');
    if (!match || match[1] === undefined) {
      throw new Error(`Invoice link does not carry an amount: "${href}"`);
    }
    return Number(match[1]);
  }
}
