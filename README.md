# automationexercise.com - Playwright + TypeScript test suite

UI and API automation for the public practice site <https://automationexercise.com>, written
against the "Project 4 - E-Commerce Platform Automation Exercise" brief: five end-to-end UI
scenarios plus API checks, in a structure that can be read, extended and defended line by line.

Everything here was written against the live site and the live API documentation, not from
memory. Where the site disagrees with its own documentation, the tests follow the site and the
difference is written down in [NOTES.md](NOTES.md#live-behaviour-observations).

## Prerequisites

- Node.js 18 or newer (built and run on Node 22)
- npm 9 or newer
- Network access to `automationexercise.com` (the suite runs against the live demo site)

## Install

```bash
npm ci          # or: npm install
npx playwright install chromium
```

`npx playwright install chromium` downloads the browser Playwright drives. Run
`npx playwright install --with-deps chromium` instead on a bare Linux box that is missing
system libraries.

## Configuration

Every setting has a working default, so a fresh clone runs with no `.env` file. Copy
`.env.example` to `.env` only when you want to change something.

| Variable | Default | Purpose |
| --- | --- | --- |
| `BASE_URL` | `https://automationexercise.com` | UI base URL |
| `API_BASE_URL` | same as `BASE_URL` | API host, kept separate so a mock or proxy can be used |
| `HEADLESS` | `true` | `false` shows the browser |
| `BROWSER_CHANNEL` | *(empty)* | Empty drives the Chromium Playwright downloaded; set it to an installed browser (`chrome`, `msedge`) when that download is blocked |
| `VIDEO` | `retain-on-failure` | Failure-recording video mode; `off` where ffmpeg cannot be installed |
| `TEST_TIMEOUT_MS` | `60000` | Per-test timeout |
| `EXPECT_TIMEOUT_MS` | `10000` | Per-assertion timeout |
| `ACTION_TIMEOUT_MS` | `15000` | Per-action timeout |
| `NAVIGATION_TIMEOUT_MS` | `30000` | Per-navigation timeout |
| `SLOW_MO_MS` | `0` | Slows each browser action, useful when demoing |
| `WORKERS` | `2` | Parallel workers; capped on purpose (shared demo site) |
| `BLOCK_ADS` | `true` | Blocks ad/tracker hosts; see [NOTES.md](NOTES.md#the-ad-problem) |
| `TEST_EMAIL_PREFIX` / `TEST_EMAIL_DOMAIN` | `qa.ziad` / `example.com` | Shape of generated emails |

### Running where browser downloads are blocked

Some managed laptops block the download of Playwright's browser binaries. Point the suite at a
Chromium that is already installed instead - the config only sets `channel` when the variable is
non-empty, so CI and every unconfigured machine keep using Playwright's own browser:

```bash
# local .env, git-ignored
BROWSER_CHANNEL=msedge
VIDEO=off
```

`VIDEO=off` is only needed where ffmpeg (Playwright's video recorder) cannot be installed either;
screenshots and traces still cover a failure. Neither setting changes what the tests do.

No secrets are stored in the repository. `.env` is git-ignored; `.env.example` documents every
key. The payment details in `data/payment.json` are the brief's dummy values for a practice
shop that never charges a card.

## Running the tests

```bash
npm test                 # everything: API project then UI project
npm run test:api         # API only (no browser)
npm run test:ui          # UI only
npm run test:headed      # UI with a visible browser
npx playwright test tests/ui/04-cart.spec.ts          # one spec
npx playwright test -g "removing a product"           # one test by title
npm run typecheck        # tsc --noEmit
npm run report           # open the last HTML report
```

The HTML report is written to `playwright-report/`, the JSON results to
`test-results/results.json`, and failure artifacts (screenshot, video, trace) to
`test-results/artifacts/`.

Last full run against the live site: **39 passed / 39** (21 API, 18 UI), 64 seconds, 2 workers.

## What is covered

### UI scenarios

| Brief | Spec | What is asserted |
| --- | --- | --- |
| 1. Register a new customer | `tests/ui/01-register.spec.ts` | Account created confirmation, logged-in name in the header, and the account read back through `GET /api/getUserDetailByEmail` with every field that was typed. Plus the duplicate-email rejection. |
| 2. Login with invalid credentials | `tests/ui/02-login.spec.ts` | The valid row, then all three invalid rows from the brief's login table, each against the exact error sentence; a cross-case check that all invalid attempts return one identical message; a check that a rejected attempt leaves no session behind. |
| 3. Search products | `tests/ui/03-search-products.spec.ts` | Four keywords from the brief's product table; each expected product's name and price; result counts; price format and unique ids; the whole UI result set compared product-by-product with `POST /api/searchProduct`; the empty-result case. |
| 4. Cart | `tests/ui/04-cart.spec.ts` | Two products (Blue Top x2, Men Tshirt x1) added through the real UI; names, prices, quantities and line totals; per-line arithmetic; cart total from the displayed lines; removal of one product and the recomputed total; the emptied-cart state. |
| 5. Checkout | `tests/ui/05-checkout.spec.ts` | Delivery and billing addresses against the registered account, order review lines, the checkout total recomputed from the review table, dummy payment, order confirmation, and the charged amount taken from the invoice link the site generated. |

### API checks

| Endpoint | Spec | Covered |
| --- | --- | --- |
| `GET /api/productsList` | `tests/api/01-products.api.spec.ts` | Status, `responseCode`, catalogue shape, unique ids, price format, a known product |
| `POST /api/productsList` | same | Negative: unsupported method (405 in body) |
| `GET /api/brandsList` | same | Status, structure, non-empty brands |
| `PUT /api/brandsList` | same | Negative: unsupported method (405 in body) |
| `POST /api/searchProduct` | `tests/api/02-search.api.spec.ts` | Four keywords, expected products, the documented name-or-category matching rule, unmatched term returns an empty list |
| `POST /api/searchProduct` (no parameter) | same | Negative: documented 400 and exact message |
| `POST /api/createAccount` | `tests/api/03-account.api.spec.ts` | Creation, then read-back through `getUserDetailByEmail` |
| `POST /api/createAccount` (duplicate) | same | Negative: 400 `Email already exists!` |
| `PUT /api/updateAccount` | same | Update persisted, verified by a read-back |
| `DELETE /api/deleteAccount` | same | Deletion, then read-back reports 404; a second delete reports 404 |
| `GET /api/getUserDetailByEmail` | same | Read-back of the created account; negative: missing `email` parameter |
| `POST /api/verifyLogin` | `tests/api/04-login.api.spec.ts` | Valid credentials, wrong password, unknown email, missing parameter (negative), `DELETE` (negative: 405) |

Every account created by the suite - through the API or through the UI - is deleted in a
fixture teardown, including when a test fails. See [Cleanup](#cleanup).

## Project structure

```
automationexercise-playwright/
├── api/
│   ├── ApiClient.ts           one typed method per endpoint; request building lives here only
│   └── types.ts               response/payload types and the documented message strings
├── data/
│   ├── registration.json      the customer record from the brief's data table
│   ├── login-cases.json       valid + invalid login rows, with the expected outcome
│   ├── products.json          search keywords, expected products, cart contents
│   └── payment.json           dummy card details
├── fixtures/
│   └── fixtures.ts            custom fixtures: page objects, API client, test accounts, cart
├── pages/
│   ├── BasePage.ts            navigation, header, session helpers shared by every screen
│   ├── HomePage.ts            landing page
│   ├── LoginPage.ts           /login: both the login and the signup form
│   ├── SignupPage.ts          /signup: the account information form
│   ├── ProductsPage.ts        /products and its search results
│   ├── ProductDetailsPage.ts  /product_details/:id
│   ├── CartPage.ts            /view_cart
│   ├── CheckoutPage.ts        /checkout: addresses and order review
│   ├── PaymentPage.ts         /payment: card form
│   ├── OrderPlacedPage.ts     /payment_done/:amount
│   └── AccountDeletedPage.ts  /delete_account
├── tests/
│   ├── ui/                    one spec per scenario
│   └── api/                   one spec per endpoint family
├── utils/
│   ├── env.ts                 typed configuration with defaults and fail-fast URL validation
│   ├── email.ts               unique email / name generation
│   ├── money.ts               "Rs. 500" parsing and totals
│   └── ads.ts                 ad/tracker blocking and overlay dismissal
├── docs/
│   └── failure-evidence/      what a failing run produces (screenshot, trace, error context)
├── playwright.config.ts       two projects (api, ui), timeouts, artifacts, reporters
├── tsconfig.json              strict TypeScript, no emit
├── README.md                  this file
├── NOTES.md                   design decisions, site quirks, limitations, interview questions
├── DECISIONS.md               decision log: options, trade-offs, choice, reasoning
└── EXTENDING.md               recipes for changing the suite
```

## How the pieces fit

```
test  →  fixture  →  page object / API client  →  browser / HTTP
```

- **Tests** contain the scenario and the assertions. They never build a locator or a request.
- **Fixtures** (`fixtures/fixtures.ts`) hand a test the page objects it asks for, an API client,
  and ready-made state: `registeredUser`, `loggedInUser`, `cartWithItems`.
- **Page objects** own locators and intent methods (`searchFor`, `removeProduct`).
- **ApiClient** owns request shapes and response types.

A test that needs a logged-in customer with a filled cart says so in its arguments:

```ts
test('places an order', async ({ cartWithItems, cartPage, checkoutPage }) => { ... });
```

## Test data

- All data lives in `data/*.json`. No dynamic value is written inside a spec.
- The registration record, login rows, product keywords, cart quantities and payment details are
  the values from the brief's data tables, so the code and the exercise can be compared line by line.
- Customer emails are generated: `<prefix>.<base36 timestamp>.<random>@example.com`
  (`utils/email.ts`). `example.com` is reserved by RFC 2606, so nothing can be delivered to it.
  Uniqueness matters because the demo site keeps accounts forever and other candidates share it.
- Prices are read from the page or the API response and compared as numbers, not as hardcoded
  strings, wherever the brief allows it. Where a product's price is pinned in `data/products.json`
  it is also cross-checked against the API in the same test, so a catalogue change fails loudly
  instead of silently drifting.

## Cleanup

| Account created by | Removed by |
| --- | --- |
| `registeredUser` / `loggedInUser` / `cartWithItems` fixtures (created through the API) | The `registeredUser` fixture teardown, `DELETE /api/deleteAccount` |
| A test that registers through the UI | The `accountTracker` fixture, which deletes every tracked email in teardown |

Teardowns run after a failed test too, and treat `404 Account not found!` as success (something
already removed it). A `200`/`404`-only rule means a real leak fails the run instead of passing
quietly.

The demo site has no endpoint for deleting a placed order; orders created by scenario 5 disappear
with the account that placed them.

## Reporting and diagnostics

- `playwright-report/` - HTML report with steps, attachments and error context.
- `test-results/results.json` - machine-readable results.
- On failure: screenshot (`only-on-failure`), video (`retain-on-failure`), and a trace
  (`on-first-retry`, so a retried failure in CI carries a full trace).
- `docs/failure-evidence/` shows what those artifacts look like for a real failure.

## Limitations and things not automated

| Item | Why |
| --- | --- |
| No cross-browser matrix (Firefox/WebKit) | The suite is Chromium-only by design; adding the other engines is a project entry and a config change, but they were not exercised here. |
| No mobile viewport project | On the responsive layout the "Add to cart" action exists twice (visible block + hover overlay) and the overlay intercepts the click. It needs its own locator strategy; shipping a flaky project would be worse than documenting it. |
| `invalid_user@example.com` / `unregistered@example.com` are shared literals from the brief | If another candidate registers one of those addresses with the brief's password on the shared demo site, the invalid-login rows would start passing a login. The failure would be honest, but it is a shared-environment risk. |
| No visual regression checks | Out of scope for the brief; the site is ad-funded and its layout is not stable enough to be a reliable baseline. |
| The site's newsletter, contact form and product reviews | Not part of the five scenarios; they submit to third-party services (a real mailing list) and would create noise outside the task. |
| Order deletion | No documented endpoint exists; orders are cleaned up by deleting the account. |

## Documentation

- [NOTES.md](NOTES.md) - why the suite is built this way, the site's quirks, and the questions this
  project invites with honest answers.
- [DECISIONS.md](DECISIONS.md) - the decision log: options, trade-offs, choice, and when to choose
  differently.
- [EXTENDING.md](EXTENDING.md) - recipes for adding a page, a test, an endpoint, data, or changing
  configuration.
