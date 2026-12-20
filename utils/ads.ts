import type { BrowserContext, Page } from '@playwright/test';

/**
 * automationexercise.com is ad-funded: it embeds Google AdSense.
 *
 * Two real problems follow, both seen on this site:
 *  1. Google's annotation script injects markup *inside* product cards. On the
 *     search results the product name element becomes
 *     `<p><a class="google-anno">...</a><div class="google-anno-skip" role="link"
 *     aria-label="Jeans variety">...</div></p>`, so the card text reads
 *     "Soft Stretch JeansJeans variety" and a new clickable element appears where
 *     a plain product name used to be.
 *  2. The AdSense iframe (id `aswift_*`) and Google's "vignette" interstitial can
 *     overlay the page and swallow clicks.
 *
 * Fixing that per-test with waits and "dismiss the popup" helpers is fragile and
 * hides the real cause. The ads are third-party noise with no business value for
 * these scenarios, so we stop them at the network layer once per browser context:
 * deterministic markup, no interstitials, and faster runs.
 */
export const AD_HOST_PATTERNS: readonly RegExp[] = [
  /googlesyndication\.com/i,
  /doubleclick\.net/i,
  /googleadservices\.com/i,
  /adservice\.google\./i,
  /googletagservices\.com/i,
  /googletagmanager\.com/i,
  /google-analytics\.com/i,
  /analytics\.google\.com/i,
  /amazon-adsystem\.com/i,
  /taboola\.com/i,
  /outbrain\.com/i,
  /criteo\.(com|net)/i,
  /facebook\.net/i,
];

export function isAdRequest(url: string): boolean {
  return AD_HOST_PATTERNS.some((pattern) => pattern.test(url));
}

/** Aborts ad/tracker requests for every page created in this context. */
export async function blockAdTraffic(context: BrowserContext): Promise<void> {
  await context.route('**/*', async (route) => {
    if (isAdRequest(route.request().url())) {
      await route.abort().catch(() => undefined);
      return;
    }
    await route.continue().catch(() => undefined);
  });
}

/**
 * Defence in depth for runs with BLOCK_ADS=false (or if a new ad vendor appears):
 * removes the known overlay containers if they are present. It never waits - a
 * missing overlay is the normal case and must not cost time.
 */
export async function dismissAdOverlays(page: Page): Promise<void> {
  await page
    .evaluate(() => {
      const selectors = [
        '#google_vignette',
        'ins.adsbygoogle',
        'div[id^="aswift_"]',
        'iframe[id^="aswift_"]',
        'iframe[name^="google_ads"]',
        '.google-anno-skip',
      ];
      for (const selector of selectors) {
        document.querySelectorAll(selector).forEach((element) => element.remove());
      }
    })
    .catch(() => undefined);
}
