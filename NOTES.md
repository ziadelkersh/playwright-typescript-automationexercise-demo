# Design notes

Why the suite looks the way it does, what the site actually does, and the questions this project
invites. The decision log with options and trade-offs is in [DECISIONS.md](DECISIONS.md); the
how-to-change-it recipes are in [EXTENDING.md](EXTENDING.md).

## 1. Shape of the solution

```
tests/           scenarios and assertions
fixtures/        typed setup: page objects, API client, accounts, cart
pages/           locators and intent methods, one class per screen
api/             request shapes, response types, documented messages
data/            all test data, JSON
utils/           env, email, money, ads
```

The rule that keeps this honest: a spec may not contain a locator, a request, or a raw URL. If a
test needs something from the page or the API, that knowledge belongs to a page object or the
client. The payoff is concrete - when the site changes a selector, exactly one file changes.

## 2. Locator strategy

Priority used, in order:

1. **The site's own test hooks.** The site ships `data-qa` attributes on the inputs and buttons of
   the login, signup and payment screens. `playwright.config.ts` sets
   `testIdAttribute: 'data-qa'`, so `page.getByTestId('login-email')` targets the site's own
   contract instead of a CSS path someone invented. That single config line is why no page object
   contains `#id_gender1`-style selectors for those screens.
2. **Roles and accessible names** for anything a user clicks or reads: `getByRole('heading', {
   name: 'Searched Products' })`, `getByRole('link', { name: 'Proceed To Checkout' })`,
   `getByRole('radio', { name: 'Mr.' })`.
3. **Labels, placeholders and names** where the markup offers them: `getByPlaceholder('Search
   Product')`, `textarea[name="message"]`.
4. **Narrow, semantic CSS** only where none of the above exists and the site gives a stable hook:
   `#cart_info_table`, `tr[id^="product-"]`, `.cart_total .cart_total_price`, `.productinfo`.

What is deliberately absent: no `nth-child` chains, no absolute XPath, no text matching on values
that change (prices, dates), and no locator that depends on DOM order.

Three cases where the obvious locator is wrong, and what replaced it:

- **Product cards render twice.** Every card contains `.productinfo` (visible) and
  `.product-overlay` (visible on hover) with identical text and an identical add-to-cart button. A
  page-wide `getByText('Blue Top')` matches two nodes and fails Playwright's strict mode. Card
  locators are scoped to `.productinfo`.
- **"Proceed To Checkout" has no link role.** It is `<a class="btn check_out">` with no `href` -
  navigation happens in a jQuery handler - so `getByRole('link', ...)` finds nothing. It is located
  by its text within `a.check_out`.
- **"Logged in as X" is not a link.** It is a bare `<a>` with the name inside `<b>`. The header
  locator is scoped to `header#header` and asserts `toContainText(name)`, so it does not depend on
  the nested markup.

## 3. Page objects

- One class per screen, extending `BasePage` for navigation and the shared header. `LoginPage`
  covers two forms because `/login` is one screen with one URL.
- Locators are private getters declared once at the top of the class; public methods read like
  intent (`searchFor`, `removeProduct`, `payWith`).
- Methods that only change state return `this`, so a flow chains:
  `await loginPage.openLogin(); await loginPage.login(email, password)`.
- Page objects never assert business outcomes on behalf of the test. They do assert their own
  post-conditions (the "added to cart" modal appeared, the row is gone), because those are part of
  the action's meaning, not the test's judgement.
- No page object knows about another page object. Navigation between screens happens in the test
  (or through a header method), which keeps each class usable on its own.

`SignupPage.fillAccountInformation(data)` takes a `RegistrationData` object rather than fourteen
positional arguments. That type is separate from the API's `AccountPayload` on purpose: the UI
labels the fields `address1`, `zipcode`, `birthDay`; the API calls them `address1`, `zipcode`,
`birth_date`. The one place those vocabularies meet is `toAccountPayload()` in the fixtures.

## 4. Fixtures and their scope

`fixtures/fixtures.ts` extends Playwright's `test` with:

| Fixture | Scope | What it gives a test |
| --- | --- | --- |
| `adBlocker` | auto, per test | Aborts ad/tracker requests for the context before any navigation |
| `accountTracker` | per test | `track(email, password)`; deletes everything tracked in teardown |
| `apiClient` | per test | Typed API client on its own request context (no browser cookies) |
| `registeredUser` | per test | A real account created through the API, deleted in teardown |
| `loggedInUser` | per test | `registeredUser` plus a real UI login, so the session cookie is genuine |
| `cartWithItems` | per test | `loggedInUser` plus the configured products in the cart, with expected line totals |
| page objects | per test | `loginPage`, `cartPage`, ... constructed with the test's page |

Everything is test-scoped rather than worker-scoped. Worker-scoped accounts would save a few
requests but would share one identity across tests, and one test's cleanup or a mid-test failure
would break the next one. Isolation is worth the extra API call.

`loggedInUser` logs in through the UI rather than by copying a cookie, because the cart and
checkout screens are rendered from the server-side session. Faking the session would test a state
no user can produce.

## 5. Synchronization

- No `waitForTimeout` anywhere in `pages/`, `fixtures/` or `tests/`. Playwright's auto-waiting plus
  web-first assertions do the waiting.
- Navigation waits for `domcontentloaded`, not `networkidle`: the page keeps ad and analytics
  requests open, so `networkidle` either never settles or waits for the timeout. What the test
  actually depends on is asserted explicitly afterwards (a heading, a row, a URL).
- Action completion is asserted where the action's result lives: adding to the cart waits for the
  "Your product has been added to cart." modal; removing a line waits for the row to detach;
  searching waits for `searchParams.get('search')` to equal the term.
- Retries are `0` locally and `1` in CI (`retries: process.env.CI ? 1 : 0`). A flaky test that
  passes on retry is still a flaky test; the retry exists so a genuine transient on a shared demo
  site does not fail a pipeline, and `trace: 'on-first-retry'` captures the trace when it happens.

## 6. Test data

- Everything in `data/*.json`: the customer record, the login rows, the search keywords, the cart
  contents and the card details. The values are the ones in the brief's tables.
- Generated at runtime: the email (`utils/email.ts`) and nothing else. The site only requires the
  email to be unique, so keeping the rest fixed makes assertions readable and diffable.
- Where the brief says prices may change, the test does not trust the data file: it compares the
  UI listing against the API response for the same query, and compares money as parsed numbers
  (`utils/money.ts`) rather than strings, so `Rs. 1000` and `Rs. 1,000` cannot produce a false pass
  or a false failure.
- Accounts are cleaned up through `DELETE /api/deleteAccount`, from fixture teardown, whether the
  test passed or failed.

## 7. API assertion approach

The single most important fact about this API: **it answers HTTP 200 even when the call failed.**
The real outcome is `responseCode` in the JSON body. The docs quote response codes per endpoint
(201 for createAccount, 405 for an unsupported method); in practice the HTTP status line is 200 and
the documented code is in the body.

So `ApiClient` returns `{ httpStatus, body }` and every test asserts both. That records the gap
instead of hiding it, and it means a change in either layer is noticed:

```ts
expect(created.httpStatus, 'createAccount HTTP status').toBe(200);
expect(created.body.responseCode).toBe(201);
expect(created.body.message).toBe('User created!');
```

Other deliberate choices:

- Responses are typed (`api/types.ts`), so a spec cannot assert on a field the API does not return.
- Documented message strings live in one constant (`API_MESSAGES`), so a wording change is one edit.
- The client is built on a separate `APIRequestContext`, never the browser's cookies: an API test
  that silently rode on a UI session would be a false pass.
- A non-JSON body (Cloudflare challenge, HTML error page) throws with the status and the first 200
  characters, because "Unexpected token <" hides the real cause.
- Up to three attempts exist for transport errors (`socket hang up`, resets) on the shared host.
  A wrong response is never retried: a 400, a 404 or an unexpected `responseCode` fails on the
  first attempt.

## 8. Live behaviour observations

Everything below was observed on the live site while building this suite. Where it differs from the
documentation, the test follows the live behaviour and the difference is noted here.

**API**

1. All endpoints return HTTP 200, including errors. `createAccount` returns HTTP 200 with
   `responseCode: 201`; `POST /api/productsList` returns HTTP 200 with `responseCode: 405`.
2. `searchProduct` matches the term against the product name **and** its category. Searching `top`
   returns 14 products, including "Little Girls Mr. Panda Shirt" (category: Tops) whose name does
   not contain the term. Asserting "every name contains the term" would be wrong.
3. A search with no match returns HTTP 200, `responseCode: 200` and an empty `products` array. The
   docs do not define this case; it is not a 404.
4. `getUserDetailByEmail` for an unknown address returns `responseCode: 404` with
   `"Account not found with this email, try another email!"` - a message the docs do not quote.
5. Deleting an account twice returns `responseCode: 404` `"Account not found!"` on the second call.
6. `createAccount` with an existing email returns `responseCode: 400` `"Email already exists!"`.
7. `verifyLogin` returns `404 User not found!` for both a wrong password and an unknown address, and
   never sets a session cookie.
8. `PUT /api/updateAccount` works and is persisted: a read-back after the call shows the new values.

9. A deliberate plain-GET probe on 20 Dec 2026 found `/api/cart`, `/api/order`, `/api/createOrder`, `/api/checkout` and `/api/addToCart` return HTTP 404 HTML error pages, not JSON; `/api/cart` says "Page not found at /api/cart". `/api/productsList` returns HTTP 200 JSON as a control. These routes do not exist as undocumented-but-working endpoints, so cart, checkout and payment are automated through the UI without assuming or inventing an API endpoint.

**UI**

10. `/account_created` renders the header in its **logged-out** state even though the session cookie
   is already set. "Logged in as X" only appears after continuing to the home page.
11. The signup screen pre-fills name and email and disables the email field. A duplicate signup
    stays on `/login` with `"Email Address already exist!"` (sic).
12. A rejected login re-renders `/login` with `"Your email or password is incorrect!"` - the same
    sentence for an unknown address and a wrong password.
13. Adding the same product again **increments** the quantity instead of adding a second line.
14. The cart page has **no grand total row**; the total only exists on `/checkout`. "Verify the
    cart total" therefore means summing the displayed line totals on the cart, and comparing with
    the checkout total row.
15. Quantity in the cart is a disabled `<button>`, not an input - read it, never type it.
16. "Proceed To Checkout" is an `<a>` with no `href`; when logged out, clicking it opens a
    "Register / Login to proceed" modal instead of navigating.
17. The order confirmation at `/payment_done/<amount>` exposes the charged amount twice: in the URL
    and in the invoice link (`/download_invoice/<amount>`). The suite compares that number with the
    total it computed from the cart.
18. Product cards render their content twice (visible block + hover overlay), which is why card
    locators are scoped to `.productinfo`.

**The ad problem**

19. The site is ad-funded. Two consequences were observed:
    - Google's annotation script injects markup **inside** product name elements, so the card text
      becomes `"Soft Stretch JeansJeans variety"` and a new clickable `<div role="link"
      aria-label="Jeans variety">` appears inside the product `<p>`. Any text or role-based
      assertion on product cards becomes unstable with ads loaded.
    - AdSense iframes (`aswift_*`) and Google's "vignette" interstitial can cover the page and
      swallow clicks.

    Fix: `utils/ads.ts` aborts ad and tracker hosts at the network layer, once per browser context,
    and `dismissAdOverlays()` removes the known overlay containers as a fallback. This is a
    deliberate trade-off, discussed in [DECISIONS.md](DECISIONS.md#ad-blocking): the ads are
    third-party noise with no business meaning for these scenarios, and blocking them makes the
    markup deterministic instead of adding sleeps and "dismiss the popup" retries.

## 9. Known limitations

- Chromium only. Firefox and WebKit are a project entry away but were not exercised.
- The responsive/mobile layout was probed and deliberately not shipped as a project: on mobile the
  hover overlay is the visible layer, so the add-to-cart locator needs a different strategy, and a
  half-working mobile project would be worse than an honest omission.
- `invalid_user@example.com` and `unregistered@example.com` come from the brief's table. They are
  shared literals on a shared demo site: if another candidate registers one of them with the
  brief's password, the corresponding negative test would legitimately fail. Changing them is a
  one-line edit in `data/login-cases.json`.
- The site has no endpoint to delete an order; orders vanish with the account that placed them.
- Prices, product ids and result counts in `data/products.json` are pinned values. They are
  cross-checked against the API inside the same tests, so a catalogue change fails with a clear
  diff rather than passing on stale data.
- The suite needs network access to a live third-party site. It is not hermetic; there is no mock
  server, by design (the brief is about the real application).

## 10. Interview questions this project invites - with honest answers

**"Why page objects and not just helper functions?"**
Because locators and flows change at different rates. A page object keeps one screen's locators in
one file; helper functions tend to become a grab-bag where a change to the cart touches a file that
also knows about login. The cost is more files - eleven page objects for eleven screens - and that
is acceptable here. For a site with heavy shared components (a header, a product grid reused on
three screens) I would add component objects and have page objects compose them.

**"Your page objects are thin. Why not put the assertions in them?"**
Assertions are the test's judgement. If `CartPage.expectRow` lived inside `removeProduct`, a test
could no longer say "removing a product leaves the other line untouched" - it would inherit
whatever the page object decided to check. Page objects assert their own post-conditions (the modal
appeared, the row detached); the test asserts the business outcome.

**"Why do the fixtures create accounts through the API when scenario 1 registers through the UI?"**
Scenario 1 exists to prove the UI registration works, so it must use the UI. Every other scenario
needs a logged-in customer, not a registration test; creating that customer through the API keeps
those tests focused and much faster, and avoids five UI registrations per run against a shared
demo site.

**"Why test-scoped fixtures instead of worker-scoped? You are making five logins."**
Isolation. A worker-scoped account is shared state: one test's cleanup, or one failed test, breaks
the next one in that worker. Five logins cost about fifteen seconds; a flaky suite costs the
reviewer's trust.

**"Why block ads? Isn't that hiding the real application?"**
Blocking ads removes third-party code that has no business meaning here and that actively corrupts
the page under test - Google injects elements inside product name nodes and can cover the page with
an interstitial. The alternative (dismiss overlays, retry clicks, tolerate polluted text) makes the
suite slower and less deterministic without testing anything about the shop. If ads were part of
the product (ad revenue reporting, for instance), I would not block them; I would assert against
the ad container instead.

**"You assert HTTP 200 and then responseCode 201 for the same call. Why both?"**
Because the API answers HTTP 200 for everything and reports the real outcome in the body. Asserting
only the body would miss a future change to the transport layer; asserting only the status would be
meaningless. Asserting both documents the divergence in the test itself.

**"How do you know the search results are correct, rather than just present?"**
The UI list is compared product-by-product with the search API response for the same term, and the
brief's expected products are checked for name and price. Two independent views of the same data
have to agree, which catches a listing that silently drops or re-prices a product.

**"What happens if the site changes a price?"**
A pinned price in `data/products.json` fails the assertion, and the same test's UI/API comparison
shows whether the UI or the API moved. That is a deliberate tripwire: a catalogue change should be
noticed and the data file updated, not silently absorbed.

**"Why no hard waits anywhere?"**
A fixed sleep is a bet on the site's speed. Every wait in this suite is an assertion on a state the
test actually needs: a heading, a URL query parameter, a modal, a detached row. Playwright's
auto-waiting covers actionability; the assertions cover the rest.

**"How would you run this in CI?"**
`npm ci && npx playwright install --with-deps chromium && npm test`, with `CI=true` to enable one
retry and `forbidOnly` to fail on a stray `test.only`. Workers are capped at 4 because the target
is a shared public site, and the HTML report and `test-results/` are published as artifacts.

**"What would you do differently for a real product?"**
A test environment with seeded data instead of a shared demo site, API-based setup and teardown
through the product's own endpoints, a mock for third-party scripts, and a small number of
end-to-end journeys backed by many fast component/API tests. The structure here already separates
those layers, so that change is additive rather than a rewrite.

**"Which part of this are you least happy with?"**
The pinned product prices and ids in `data/products.json`. They are cross-checked, so they fail
loudly rather than lying, but they are still a maintenance cost. A catalogue endpoint that lists
products with stable ids would let the data file hold only keywords, not prices.
