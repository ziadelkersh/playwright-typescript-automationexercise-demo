import { expect, test } from '../../fixtures/fixtures';
import { formatRupees, parseRupees, sumAmounts } from '../../utils/money';

/**
 * Scenario 4 - cart contents, totals and removal.
 *
 * The cart fixture already added the configured products through the real UI
 * (listing for one, product details with a quantity for the other) and asserted
 * the "added to cart" confirmation each time. This spec then verifies what the
 * cart screen shows and that its arithmetic is consistent.
 */
test.describe('Shopping cart', () => {
  test('shows both products with correct prices, quantities and line totals', async ({
    cartWithItems,
    cartPage,
  }) => {
    const { items, total } = cartWithItems;

    const rows = await cartPage.readRows();
    expect(rows, 'number of cart rows').toHaveLength(items.length);

    for (const item of items) {
      await cartPage.expectRow(item);
    }

    // Arithmetic invariant, per row: price x quantity = line total.
    for (const row of rows) {
      expect(parseRupees(row.lineTotal), `line total of ${row.name}`).toBe(
        parseRupees(row.price) * row.quantity,
      );
    }

    // Arithmetic invariant, whole cart: the displayed lines add up to the total.
    expect(await cartPage.displayedTotal()).toBe(total);
    expect(formatRupees(total)).toBe(
      formatRupees(sumAmounts(items.map((item) => parseRupees(item.price) * item.quantity))),
    );
  });

  test('removing a product updates the cart and the total', async ({ cartWithItems, cartPage }) => {
    const { items } = cartWithItems;
    const removed = items[1];
    const remaining = items[0];
    if (!removed || !remaining) throw new Error('cartItems data must contain two products');

    await expect(cartPage.rows).toHaveCount(2);
    await cartPage.removeProduct(removed.name);

    // The removed row is gone and the survivor is untouched.
    await expect(cartPage.rows).toHaveCount(1);
    await cartPage.expectRow(remaining);
    await expect(cartPage.rowByName(removed.name)).toHaveCount(0);

    // The total is recomputed from the remaining line only.
    expect(await cartPage.displayedTotal()).toBe(parseRupees(remaining.lineTotal));
  });

  test('an emptied cart shows the empty-cart state', async ({ cartWithItems, cartPage }) => {
    const { items } = cartWithItems;

    for (const item of items) {
      await cartPage.removeProduct(item.name);
    }

    await cartPage.expectEmpty();
  });
});
