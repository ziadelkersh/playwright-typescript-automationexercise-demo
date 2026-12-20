# Extending the suite

Recipes, not theory. Each one names the exact files, the steps in order, and the command that
proves it still works.

Two rules keep the project easy to change:

- **One kind of knowledge, one place.** Locators live in `pages/`, request shapes in `api/`, data in
  `data/`, configuration in `utils/env.ts`, wiring in `fixtures/fixtures.ts`. If you are about to
  write something twice, put it in the owning layer first.
- **Small files, obvious names.** A new screen gets its own page object; a new endpoint family gets
  its own spec; a new value gets a key in the relevant JSON file. No file here should need a map.

Run `npm run typecheck` after any change that touches TypeScript; it is the fastest way to catch a
mistake before the browser starts.

---

## 1. Add a new page object (example: `/contact_us`)

**Goal:** a new screen other tests can use.

**Files to touch:** `pages/ContactUsPage.ts` (new), `fixtures/fixtures.ts`.

1. Create `pages/ContactUsPage.ts`. Extend `BasePage` so navigation and the header come for free:

   ```ts
   import { expect, type Locator } from '@playwright/test';
   import { BasePage } from './BasePage';

   export class ContactUsPage extends BasePage {
     static readonly path = '/contact_us';

     private get nameInput(): Locator {
       return this.page.getByPlaceholder('Name');
     }

     async openContactUs(): Promise<this> {
       await this.open(ContactUsPage.path);
       return this;
     }

     async expectLoaded(): Promise<void> {
       await expect(this.page.getByRole('heading', { name: 'Contact Us' })).toBeVisible();
     }
   }
   ```

   Declare locators as private getters at the top, public intent methods below, and return `this`
   from methods that only change state. If the screen needs a new browser context or extra state,
   take it as a constructor argument (the fixtures then pass it).

2. Wire it into the fixtures. In `fixtures/fixtures.ts`:
   - add the import at the top: `import { ContactUsPage } from '../pages/ContactUsPage';`
   - add the field to `type PageFixtures`: `contactUsPage: ContactUsPage;`
   - add the factory next to the others:
     ```ts
     contactUsPage: async ({ page }, use) => use(new ContactUsPage(page)),
     ```

3. Verify: `npm run typecheck`, then use it in a throwaway test (§2) and run
   `npx playwright test --project=ui -g "your test title"`.

**Rule of thumb:** if the screen needs a locator, it belongs in the page object. If it needs to be
constructed differently per test, it becomes a fixture that takes options instead of a plain factory.

## 2. Add a new UI test

**Goal:** a new scenario using existing page objects and fixtures.

**Files to touch:** `tests/ui/<nn>-<name>.spec.ts` (new or existing).

1. Import the extended `test` and `expect` from the fixtures - never from `@playwright/test`, or the
   custom fixtures will not exist:

   ```ts
   import { expect, test } from '../../fixtures/fixtures';

   test.describe('Contact form', () => {
     test('shows the contact screen', async ({ contactUsPage }) => {
       await contactUsPage.openContactUs();
       await contactUsPage.expectLoaded();
     });
   });
   ```

2. Ask for the state you need by name: `loggedInUser` for a session, `cartWithItems` for a filled
   cart, `registeredUser` for an account without logging in, `apiClient` for API calls. Each is
   created and cleaned up for you.
3. Put values in `data/*.json`, not in the spec. If the test loops over cases, loop over the data
   array (`for (const item of cases) test(...)`) instead of copy-pasting tests.
4. Verify: `npx playwright test tests/ui/<file>.spec.ts --project=ui`.

**Rule of thumb:** a spec may not contain a locator, a URL or a request. If you need one, it goes in a
page object or the API client first.

## 3. Add a new API endpoint to the client and a test for it

**Goal:** cover a new endpoint (example: a hypothetical `GET /api/categoriesList`).

**Files to touch:** `api/types.ts`, `api/ApiClient.ts`, `tests/api/<nn>-<family>.api.spec.ts`.

1. In `api/types.ts`, add the response type and - if the endpoint documents a message - a key in
   `API_MESSAGES`:

   ```ts
   export interface CategoriesListResponse extends ApiEnvelope {
     categories: Array<{ id: number; category: string }>;
   }
   ```

2. In `api/ApiClient.ts`, add one method that delegates to `send()`:

   ```ts
   getCategoriesList(): Promise<ApiResult<CategoriesListResponse>> {
     return this.send<CategoriesListResponse>('GET', '/api/categoriesList');
   }
   ```

   `send()` already handles form encoding, the HTTP-200-with-responseCode quirk, non-JSON bodies and
   the transport retry. Do not call `request.fetch` from a spec.

3. In the spec, assert the HTTP status, the body `responseCode`, the structure and the business data -
   and a negative case if the documentation defines one:

   ```ts
   test('GET /api/categoriesList returns the categories', async ({ apiClient }) => {
     const response = await apiClient.getCategoriesList();
     expect(response.httpStatus).toBe(200);
     expect(response.body.responseCode).toBe(200);
     expect(response.body.categories.length).toBeGreaterThan(0);
   });
   ```

4. Verify: `npx playwright test --project=api -g "categories"`.

**Before you assert anything new**, probe the live endpoint once (`curl -s -X POST ...`) and record
what it really returns. Several behaviours in this API are undocumented - see
[NOTES.md](NOTES.md#live-behaviour-observations).

## 4. Add or change test data

**Goal:** change a value, or add a field.

**Files to touch:** `data/<file>.json`, plus the matching interface and the code that consumes it.

- **Changing a value** (a password, a country, a card number): edit `data/registration.json`,
  `data/login-cases.json`, `data/products.json` or `data/payment.json`. Nothing else. Verify:
  `npm run test:ui`.

- **Adding a field to the registration record** (example: a new "fax" input), four places, in order:
  1. `data/registration.json` - add the key and its value.
  2. `pages/SignupPage.ts` - add the field to `interface RegistrationData`, then fill it inside
     `fillAccountInformation()` (one line, using its `data-qa` hook if the site has one).
  3. `api/types.ts` - add the field to `AccountPayload` if the API accepts it.
  4. `fixtures/fixtures.ts` - map it in `toAccountPayload()` (UI name on the left, API name on the
     right).
  Then, if the field is business-relevant, assert it in `tests/ui/01-register.spec.ts` (the API
  read-back block) so the round trip is proven.
  Verify: `npm run typecheck && npx playwright test tests/ui/01-register.spec.ts --project=ui`.

- **Adding a search keyword or a cart product**: add an entry to `searches` or `cartItems` in
  `data/products.json`. Read the expected values from the live site first - the suite compares the UI
  against the API, so a wrong pinned price fails immediately. Verify:
  `npx playwright test tests/ui/03-search-products.spec.ts --project=ui`.

- **Adding a login case**: add an object to `data/login-cases.json` with `caseId`, `emailSource`
  (`registered` or `literal`), `password`, `expectSuccess` and either `expectedError` or nothing. The
  loop in `tests/ui/02-login.spec.ts` picks it up automatically. Verify:
  `npx playwright test tests/ui/02-login.spec.ts --project=ui`.

## 5. Change configuration

**Files to touch:** `utils/env.ts` (add a key with a default), `.env.example` (document it),
`.env` locally (set it), `playwright.config.ts` (only if it affects `use`/projects).

- **Base URL:** set `BASE_URL` in `.env`, or run
  `BASE_URL=https://staging.example.com npx playwright test`. `API_BASE_URL` follows it unless set
  separately.
- **Timeouts:** `TEST_TIMEOUT_MS`, `EXPECT_TIMEOUT_MS`, `ACTION_TIMEOUT_MS`,
  `NAVIGATION_TIMEOUT_MS`. They are read in `utils/env.ts` and applied in `playwright.config.ts`.
- **Browser:** the `ui` project uses `devices['Desktop Chrome']`. To run headed, use
  `HEADLESS=false` (or `npm run test:headed`). To add Firefox or WebKit, install the engine
  (`npx playwright install firefox`) and add a project that reuses `./tests/ui` with
  `...devices['Desktop Firefox']`.
- **Workers:** `WORKERS=2` (default 4, capped because the demo site is shared).
- **Retries:** in `playwright.config.ts`, `retries: process.env.CI ? 1 : 0`. Change that line if you
  want a different policy; do not add retries to hide a flaky locator.
- **Trace / screenshot / video:** the `use` block in `playwright.config.ts`
  (`trace`, `screenshot`, `video`).
- **Ad blocking:** `BLOCK_ADS=false` disables network blocking; `utils/ads.ts` then still removes the
  known overlay containers, but product text will contain the injected ad markup.

Verify any of these with one test: `npx playwright test tests/ui/02-login.spec.ts --project=ui --workers=1`.

## 6. Switch the architecture, if you ever need to

Each of these is a real alternative, not a downgrade. What changes:

- **Page objects → component/flow approach.** Add `components/` (one class per repeated UI block:
  header, product card, cart table) and `flows/` (multi-screen journeys such as
  `registerNewCustomer(page)`). Page objects keep their locators; components get composed inside
  them. Files touched: new `components/`, new `flows/`, `fixtures/fixtures.ts` (expose the flow
  fixtures), and the specs that adopt the flows. Verification: the same specs must pass unchanged
  where they still use page objects, which proves the two approaches coexist.

- **JSON data → typed TS factories.** Replace `data/*.json` with `data/*.ts` exporting typed objects
  and builder functions (`buildRegistration({ city: 'Pune' })`). Files touched: `data/`, the imports
  in `fixtures/fixtures.ts`, and any spec that imports data directly (`tests/ui/02-login.spec.ts`,
  `03-search-products.spec.ts`, `05-checkout.spec.ts`). Delete `resolveJsonModule` from
  `tsconfig.json` once nothing imports JSON. Verification: `npm run typecheck && npm test`.

- **Add a reporter.** In `playwright.config.ts`, add to the `reporter` array (e.g. `['junit', {
  outputFile: 'test-results/junit.xml' }]` or `['allure-playwright']` plus its dependency). Nothing
  else changes. Verification: `npm test` and check the new output file exists.

- **Add a browser or device project.** In `playwright.config.ts`, copy the `ui` project, change
  `name` and `use`, and install the engine. Specs stay untouched - that is the point of splitting by
  layer. Verification: `npx playwright test --project=<new name>`.

- **Split by tag instead of by folder.** Add `@smoke` to the titles you want, then a project with
  `grep: /@smoke/`. The spec files do not move.

## 7. Where a shared helper goes, and when it earns its place

Helpers live in `utils/`. Current ones: `env.ts` (configuration), `email.ts` (unique identities),
`money.ts` (rupee parsing and totals), `ads.ts` (ad blocking).

**The rule:** extract to `utils/` when the same logic is needed in **two or more places** and getting
it wrong would be silent - parsing money, generating an identity, reading configuration. Do not
extract:

- something used once (it belongs where it is used, as a private method);
- page-specific knowledge (that is a page object method, not a helper);
- anything that hides an assertion behind a function name.

If a helper starts knowing about the page or the API, it has become a page object or a client method
- move it there.

**Adding a helper:** create `utils/<name>.ts` with pure functions, no `Page` or `APIRequestContext`
unless the helper is explicitly about the browser (like `ads.ts`), then import it where needed and
cover it with a unit-style assertion inside the test that first needs it. Verify:
`npm run typecheck`.
