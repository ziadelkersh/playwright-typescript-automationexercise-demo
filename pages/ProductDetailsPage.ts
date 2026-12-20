import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * /product_details/:id - the only screen with a quantity input, which is why the
 * cart scenario uses it for the multi-quantity item instead of clicking
 * "Add to cart" twice (adding the same product again increments the quantity,
 * but that is an implementation detail worth testing separately, not a
 * prerequisite for a cart total assertion).
 */
export class ProductDetailsPage extends BasePage {
  static path(productId: number): string {
    return `/product_details/${productId}`;
  }

  private get information(): Locator {
    return this.page.locator('.product-information');
  }

  get name(): Locator {
    return this.information.locator('h2');
  }

  /** Price sits in a nested span; the first one is the amount, the second wraps it. */
  get price(): Locator {
    return this.information.locator('span span').first();
  }

  get quantityInput(): Locator {
    return this.page.locator('#quantity');
  }

  get addToCartButton(): Locator {
    return this.information.locator('button.cart');
  }

  async openProduct(productId: number): Promise<this> {
    await this.open(ProductDetailsPage.path(productId));
    return this;
  }

  async expectProduct(name: string, price: string): Promise<void> {
    await expect(this.name).toHaveText(name);
    await expect(this.price).toHaveText(price);
    // Availability and brand are business facts the listing does not show.
    await expect(this.information).toContainText('Availability: In Stock');
  }

  async setQuantity(quantity: number): Promise<void> {
    await this.quantityInput.fill(String(quantity));
  }

  async addToCart(): Promise<void> {
    await this.addToCartButton.click();
    const modal = this.page.locator('#cartModal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Your product has been added to cart.');
  }
}
