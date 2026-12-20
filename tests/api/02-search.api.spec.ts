import productData from '../../data/products.json';
import { API_MESSAGES } from '../../api/types';
import { expect, test } from '../../fixtures/fixtures';

/**
 * API checks for POST /api/searchProduct.
 *
 * Two behaviours were verified against the live endpoint before being asserted:
 *  - the term is matched against the name AND the category, so a search for "top"
 *    also returns "Little Girls Mr. Panda Shirt" (category: Tops). Asserting "every
 *    name contains the term" would therefore be wrong;
 *  - a term with no match returns 200 with an empty array, not 404.
 */
test.describe('Search API', () => {
  for (const search of productData.searches) {
    test(`POST /api/searchProduct finds the products for "${search.keyword}"`, async ({ apiClient }) => {
      const response = await apiClient.searchProduct(search.keyword);

      expect(response.httpStatus).toBe(200);
      expect(response.body.responseCode).toBe(200);
      expect(response.body.products).toHaveLength(search.expectedResultCount);

      for (const expected of search.mustInclude) {
        expect(response.body.products).toContainEqual(
          expect.objectContaining({ id: expected.id, name: expected.name, price: expected.price }),
        );
      }

      // The documented matching rule: name or category contains the term.
      for (const product of response.body.products) {
        const haystack = `${product.name} ${product.category.category}`.toLowerCase();
        expect(haystack, `"${search.keyword}" should match name or category of ${product.name}`).toContain(
          search.keyword.toLowerCase(),
        );
      }
    });
  }

  test('POST /api/searchProduct without search_product returns the documented 400', async ({ apiClient }) => {
    const response = await apiClient.searchProductWithoutTerm();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(400);
    expect(response.body.message).toBe(API_MESSAGES.searchParameterMissing);
  });

  test('POST /api/searchProduct with an unmatched term returns an empty list', async ({ apiClient }) => {
    const response = await apiClient.searchProduct(productData.emptySearch.keyword);

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(200);
    expect(response.body.products).toEqual([]);
  });
});
