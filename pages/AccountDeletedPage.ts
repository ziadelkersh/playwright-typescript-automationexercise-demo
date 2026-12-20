import { expect } from '@playwright/test';
import { BasePage } from './BasePage';

/** /delete_account - shown after the session's account is removed. */
export class AccountDeletedPage extends BasePage {
  static readonly path = '/delete_account';

  async expectAccountDeleted(): Promise<void> {
    await expect(this.page.getByTestId('account-deleted')).toHaveText('Account Deleted!');
    await expect(this.page.getByText('Your account has been permanently deleted!')).toBeVisible();
    await expect(this.page).toHaveURL(/\/delete_account/);
  }
}
