import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';
import { parseRupees, sumAmounts } from '../utils/money';

/** One line of the cart table, as the site renders it. */
export interface CartRow {
  productId: number;
  name: string;
  price: string;
  quantity: number;
  lineTotal: string;
}

/**
 * /view_cart.
 *
 * Facts that shaped this page object:
 *  - rows carry the product id in the row id (`<tr id="product-1">`), which is the
 *    only place the id appears in the cart;
 *  - quantity is a disabled button, not an input, so it is read, never typed;
 *  - the cart screen has no "grand total" row - the total only exists on
 *    /checkout. "Verify the computed total" therefore means summing the line
 *    totals here and comparing with the checkout total there;
 *  - when nobody is logged in, "Proceed To Checkout" opens a login modal instead
 *    of navigating. The checkout specs always start from a logged-in session.
 */
export class CartPage extends BasePage {
  static readonly path = '/view_cart';

  private get table(): Locator {
    return this.page.locator('#cart_info_table');
  }

  get rows(): Locator {
    return this.table.locator('tbody tr[id^="product-"]');
  }

  get emptyCartNotice(): Locator {
    return this.page.locator('#empty_cart');
  }

  /**
   * "Proceed To Checkout" is an <a> with no href - navigation is done by a jQuery
   * click handler - so it has no implicit link role and getByRole('link') finds
   * nothing. Anchored on its own text plus the shared `check_out` class instead.
   */
  private get proceedButton(): Locator {
    return this.page.locator('a.check_out', { hasText: 'Proceed To Checkout' });
  }

  override async openCart(): Promise<this> {
    await this.open(CartPage.path);
    return this;
  }

  rowByName(name: string): Locator {
    return this.rows.filter({ has: this.page.getByRole('link', { name, exact: true }) });
  }

  async readRows(): Promise<CartRow[]> {
    return this.page.evaluate(() =>
      Array.from(document.querySelectorAll('#cart_info_table tbody tr[id^="product-"]')).map((row) => ({
        productId: Number((row.getAttribute('id') ?? '').replace('product-', '')),
        name: row.querySelector('.cart_description h4 a')?.textContent?.trim() ?? '',
        price: row.querySelector('.cart_price p')?.textContent?.trim() ?? '',
        quantity: Number(row.querySelector('.cart_quantity button')?.textContent?.trim() ?? '0'),
        lineTotal: row.querySelector('.cart_total .cart_total_price')?.textContent?.trim() ?? '',
      })),
    );
  }

  async expectRow(expected: { name: string; price: string; quantity: number; lineTotal: string }): Promise<void> {
    const row = this.rowByName(expected.name);
    await expect(row).toHaveCount(1);
    await expect(row.locator('.cart_price p')).toHaveText(expected.price);
    await expect(row.locator('.cart_quantity button')).toHaveText(String(expected.quantity));
    await expect(row.locator('.cart_total .cart_total_price')).toHaveText(expected.lineTotal);
  }

  /** Sum of the line totals the cart actually displays. */
  async displayedTotal(): Promise<number> {
    const rows = await this.readRows();
    return sumAmounts(rows.map((row) => parseRupees(row.lineTotal)));
  }

  async removeProduct(name: string): Promise<void> {
    const row = this.rowByName(name);
    await row.locator('a.cart_quantity_delete').click();
    // The row is removed client-side; waiting for detachment is the real
    // completion signal, not a sleep.
    await expect(row).toHaveCount(0);
  }

  async expectEmpty(): Promise<void> {
    await expect(this.rows).toHaveCount(0);
    await expect(this.emptyCartNotice).toBeVisible();
  }

  async proceedToCheckout(): Promise<void> {
    await this.proceedButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.page).toHaveURL(/\/checkout/);
  }
}
