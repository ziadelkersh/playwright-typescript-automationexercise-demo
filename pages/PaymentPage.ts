import { expect, type Locator } from '@playwright/test';
import { BasePage } from './BasePage';

/**
 * Dummy card details. The site accepts anything and never charges; these are the
 * classic test values and are not secrets (see data/payment.json).
 */
export interface PaymentData {
  nameOnCard: string;
  cardNumber: string;
  cvc: string;
  expiryMonth: string;
  expiryYear: string;
}

/** /payment - the card form of the demo shop. */
export class PaymentPage extends BasePage {
  static readonly path = '/payment';

  private get nameOnCard(): Locator {
    return this.page.getByTestId('name-on-card');
  }

  private get cardNumber(): Locator {
    return this.page.getByTestId('card-number');
  }

  private get cvc(): Locator {
    return this.page.getByTestId('cvc');
  }

  private get expiryMonth(): Locator {
    return this.page.getByTestId('expiry-month');
  }

  private get expiryYear(): Locator {
    return this.page.getByTestId('expiry-year');
  }

  private get payButton(): Locator {
    return this.page.getByTestId('pay-button');
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'Payment' })).toBeVisible();
    await expect(this.page).toHaveURL(/\/payment/);
  }

  async payWith(card: PaymentData): Promise<void> {
    await this.nameOnCard.fill(card.nameOnCard);
    await this.cardNumber.fill(card.cardNumber);
    await this.cvc.fill(card.cvc);
    await this.expiryMonth.fill(card.expiryMonth);
    await this.expiryYear.fill(card.expiryYear);
    await this.payButton.click();
    await this.page.waitForLoadState('domcontentloaded');
  }
}
