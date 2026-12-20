import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/** A product as the listing renders it. */
export interface ProductCard {
  id: number;
  name: string;
  price: string;
}

/**
 * /products and its search results (/products?search=...).
 *
 * Two traps are handled here, both visible in the real markup:
 *
 * 1. Every card renders its content twice: once in `.productinfo` (always
 *    visible) and once in `.product-overlay` (only on hover). A page-wide
 *    getByText('Blue Top') therefore matches two nodes and fails Playwright's
 *    strict mode. All card locators are scoped to `.productinfo`, the block the
 *    user actually sees without hovering.
 *
 * 2. The product id used by the cart (`data-product-id`) is not the product name
 *    and not the URL slug, so it is always read from the DOM, never derived from
 *    a name.
 */
export class ProductsPage extends BasePage {
  static readonly path = '/products';

  private get searchInput(): Locator {
    return this.page.getByPlaceholder('Search Product');
  }

  private get searchButton(): Locator {
    return this.page.locator('#submit_search');
  }

  get allProductsHeading(): Locator {
    return this.page.getByRole('heading', { name: 'All Products' });
  }

  get searchedProductsHeading(): Locator {
    return this.page.getByRole('heading', { name: 'Searched Products' });
  }

  private get cards(): Locator {
    return this.page.locator('.features_items .product-image-wrapper');
  }

  override async openProducts(): Promise<this> {
    await this.open(ProductsPage.path);
    await expect(this.allProductsHeading).toBeVisible();
    return this;
  }

  async searchFor(term: string): Promise<void> {
    await this.searchInput.fill(term);
    await this.searchButton.click();
    await this.page.waitForLoadState('domcontentloaded');
    // The site searches with a GET on /products?search=..., so the URL is the
    // cheapest proof that the result screen - not the full listing - is rendered.
    // Compared through the parsed query string, not a string pattern, because the
    // browser may encode the space as %20 or +.
    await expect(this.page).toHaveURL(
      (url) => url.pathname === '/products' && url.searchParams.get('search') === term,
    );
    await expect(this.searchedProductsHeading).toBeVisible();
  }

  /** Card for a product name, scoped to the visible half of the card. */
  cardByName(name: string): Locator {
    return this.cards.filter({ has: this.page.locator('.productinfo', { hasText: name }) }).first();
  }

  /** Everything the listing shows, in DOM order - the input for UI/API comparison. */
  async readCards(): Promise<ProductCard[]> {
    return this.page.evaluate(() =>
      Array.from(document.querySelectorAll('.features_items .product-image-wrapper')).map((card) => {
        const link = card.querySelector('a[href^="/product_details/"]');
        const id = Number((link?.getAttribute('href') ?? '').split('/').pop());
        const name = card.querySelector('.productinfo p')?.textContent?.trim() ?? '';
        const price = card.querySelector('.productinfo h2')?.textContent?.trim() ?? '';
        return { id, name, price };
      }),
    );
  }

  async addToCart(productId: number): Promise<void> {
    await this.page.locator(`.productinfo [data-product-id="${productId}"].add-to-cart`).click();
    await this.expectAddToCartConfirmation();
  }

  /**
   * Adding to the cart does not navigate: the site shows a Bootstrap modal with
   * "Your product has been added to cart." Waiting for that text is the real
   * completion signal of the action (and what a user sees).
   */
  async expectAddToCartConfirmation(): Promise<void> {
    const modal = this.page.locator('#cartModal');
    await expect(modal).toBeVisible();
    await expect(modal).toContainText('Your product has been added to cart.');
  }

  async continueShopping(): Promise<void> {
    const modal = this.page.locator('#cartModal');
    await modal.getByRole('button', { name: 'Continue Shopping' }).click();
    await expect(modal).toBeHidden();
  }

  async viewProduct(productId: number): Promise<void> {
    await this.page.locator(`a[href="/product_details/${productId}"]`).first().click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
