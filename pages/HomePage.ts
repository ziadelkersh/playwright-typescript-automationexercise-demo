import { expect } from '@playwright/test';
import { BasePage } from './BasePage';

/** The landing page. Used as the "logged in, session works" checkpoint. */
export class HomePage extends BasePage {
  static readonly path = '/';

  override async openHome(): Promise<this> {
    await this.open(HomePage.path);
    return this;
  }

  async expectLoaded(): Promise<void> {
    await expect(this.page).toHaveTitle(/Automation Exercise/i);
    // The hero carousel is the first thing the page renders above the fold.
    await expect(this.page.locator('#slider-carousel').first()).toBeVisible();
  }
}
