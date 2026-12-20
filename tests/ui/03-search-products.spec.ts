import productData from '../../data/products.json';
import { expect, test } from '../../fixtures/fixtures';
import { parseRupees } from '../../utils/money';

/**
 * Scenario 3 - search the catalogue.
 *
 * Each case proves three things:
 *  1. the search screen renders the products the data expects, with their prices;
 *  2. every card shows a well-formed price;
 *  3. the UI list is identical to what the search API returns for the same term.
 *
 * Point 3 is the interesting one: it turns a UI-only check into a consistency
 * check between two views of the same data, so a listing that silently drops or
 * re-prices a product fails here.
 */
test.describe('Product search', () => {
  for (const search of productData.searches) {
    test(`searching "${search.keyword}" shows the expected products and matches the API`, async ({
      productsPage,
      apiClient,
    }) => {
      await productsPage.openProducts();
      await productsPage.searchFor(search.keyword);

      // 1. Expected products, with their prices, are on screen.
      for (const expected of search.mustInclude) {
        const card = productsPage.cardByName(expected.name);
        await expect(card, `card for ${expected.name}`).toHaveCount(1);
        await expect(card.locator('.productinfo h2')).toHaveText(expected.price);
        await expect(card.locator('.productinfo p')).toHaveText(expected.name);
      }

      const uiCards = await productsPage.readCards();
      expect(uiCards, `result count for "${search.keyword}"`).toHaveLength(search.expectedResultCount);

      // 2. Every price is a parsable rupee amount, and the ids are unique.
      for (const card of uiCards) {
        expect(parseRupees(card.price), `price of ${card.name}`).toBeGreaterThan(0);
        expect(card.id, `id of ${card.name}`).toBeGreaterThan(0);
      }
      expect(new Set(uiCards.map((card) => card.id)).size, 'duplicate product ids in the listing').toBe(uiCards.length);

      // 3. The same query through the API must agree, product by product.
      const apiResponse = await apiClient.searchProduct(search.keyword);
      expect(apiResponse.httpStatus).toBe(200);
      expect(apiResponse.body.responseCode).toBe(200);

      const apiProducts = apiResponse.body.products
        .map((product) => ({ id: product.id, name: product.name, price: product.price }))
        .sort((a, b) => a.id - b.id);
      const sortedUiCards = [...uiCards].sort((a, b) => a.id - b.id);

      expect(sortedUiCards).toEqual(apiProducts);
    });
  }

  test('a keyword with no match returns an empty list, not an error', async ({ productsPage, apiClient }) => {
    // Documented behaviour discovered by probing the API: an unmatched search is a
    // 200 with an empty product array. Worth pinning down because the UI could
    // easily show "no products" while the API said something else.
    await productsPage.openProducts();
    await productsPage.searchFor(productData.emptySearch.keyword);

    await expect(productsPage.searchedProductsHeading).toBeVisible();
    await expect(productsPage.cardByName('Blue Top')).toHaveCount(0);

    const apiResponse = await apiClient.searchProduct(productData.emptySearch.keyword);
    expect(apiResponse.body.responseCode).toBe(200);
    expect(apiResponse.body.products).toEqual([]);
  });

  test('the search term is not echoed as a product when nothing matches', async ({ productsPage }) => {
    await productsPage.openProducts();
    await productsPage.searchFor(productData.emptySearch.keyword);

    const cards = await productsPage.readCards();
    expect(cards).toEqual([]);
  });
});
