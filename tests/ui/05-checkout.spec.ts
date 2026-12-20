import paymentData from '../../data/payment.json';
import { expect, test } from '../../fixtures/fixtures';
import type { PaymentData } from '../../pages/PaymentPage';
import { formatRupees, parseRupees, sumAmounts } from '../../utils/money';

/**
 * Scenario 5 - full checkout.
 *
 * The chain under test is: logged-in session -> cart -> address review -> order
 * review -> payment -> confirmation. The confirmation page carries the amount the
 * site actually charged in its invoice link, which is compared with the total the
 * cart showed. That comparison is what makes this an end-to-end business
 * assertion instead of a "the page said congratulations" check.
 */
test.describe('Checkout', () => {
  test('places an order and confirms the charged amount', async ({
    cartWithItems,
    cartPage,
    checkoutPage,
    paymentPage,
    orderPlacedPage,
  }) => {
    const { user, items, total } = cartWithItems;

    await cartPage.proceedToCheckout();
    await checkoutPage.expectLoaded();

    // The right account is checking out, with the address it registered with.
    await checkoutPage.expectAddresses(user);

    // Every line and the grand total survived the trip from cart to checkout.
    for (const item of items) {
      await checkoutPage.expectReviewRow(item);
    }
    await checkoutPage.expectTotal(formatRupees(total));
    await expect(checkoutPage.reviewRows).toHaveCount(items.length);

    // Recompute the total from the review table itself, independently of the data file.
    const reviewTotals = await checkoutPage.reviewRows.locator('.cart_total .cart_total_price').allTextContents();
    expect(sumAmounts(reviewTotals.map(parseRupees)), 'checkout total vs review rows').toBe(total);

    await checkoutPage.addOrderComment('Automated end-to-end checkout check - please ignore.');
    await checkoutPage.placeOrder();

    await paymentPage.expectLoaded();
    await paymentPage.payWith(paymentData as PaymentData);

    await orderPlacedPage.expectOrderPlaced();
    expect(await orderPlacedPage.chargedAmount(), 'amount on the confirmation invoice').toBe(total);
  });
});
