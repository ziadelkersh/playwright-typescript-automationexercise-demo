import { API_MESSAGES } from '../../api/types';
import { expect, test } from '../../fixtures/fixtures';

/**
 * API checks for the product catalogue.
 *
 * The contract detail that drives these assertions: every endpoint answers
 * HTTP 200 and reports the real outcome in `responseCode` inside the body. The
 * docs quote "Response Code: 405" for POST /productsList, and the body does say
 * 405 - but the HTTP status line is still 200. Both are asserted so the gap is
 * recorded in the test rather than discovered in an interview.
 */
test.describe('Products API', () => {
  test('GET /api/productsList returns the catalogue', async ({ apiClient }) => {
    const response = await apiClient.getProductsList();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(200);
    expect(Array.isArray(response.body.products)).toBe(true);
    expect(response.body.products.length).toBeGreaterThan(0);

    const ids = response.body.products.map((product) => product.id);
    expect(new Set(ids).size, 'product ids must be unique').toBe(ids.length);

    for (const product of response.body.products) {
      expect(product.name, 'product name').not.toBe('');
      expect(product.brand, 'product brand').not.toBe('');
      expect(product.price, `price format for ${product.name}`).toMatch(/^Rs\.\s[\d,]+$/);
      expect(product.category.usertype.usertype, `usertype for ${product.name}`).not.toBe('');
      expect(product.category.category, `category for ${product.name}`).not.toBe('');
    }

    // A known product with a known price: proves the endpoint serves real data,
    // not just a well-shaped empty shell.
    expect(response.body.products).toContainEqual(
      expect.objectContaining({ id: 1, name: 'Blue Top', price: 'Rs. 500' }),
    );
  });

  test('POST /api/productsList is rejected as an unsupported method', async ({ apiClient }) => {
    const response = await apiClient.postToProductsList();

    expect(response.httpStatus, 'the API answers HTTP 200 even for errors').toBe(200);
    expect(response.body.responseCode).toBe(405);
    expect(response.body.message).toBe(API_MESSAGES.methodNotSupported);
  });

  test('GET /api/brandsList returns the brand list', async ({ apiClient }) => {
    const response = await apiClient.getBrandsList();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(200);
    expect(response.body.brands.length).toBeGreaterThan(0);
    for (const brand of response.body.brands) {
      expect(brand.brand, 'brand name').not.toBe('');
    }
  });

  test('PUT /api/brandsList is rejected as an unsupported method', async ({ apiClient }) => {
    const response = await apiClient.putToBrandsList();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(405);
    expect(response.body.message).toBe(API_MESSAGES.methodNotSupported);
  });
});
