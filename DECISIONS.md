# Decision log

Every real decision in this project, with the options that were actually on the table, what was
chosen, and what would change the choice. Short enough to say out loud in an interview.

**Contents:** [Locator strategy](#locator-strategy) · [Page object granularity](#page-object-granularity) · [Page object instantiation](#where-page-objects-get-instantiated) · [Component objects](#component-objects-not-adopted) · [Fixtures and scope](#fixtures-and-their-scope) · [Test data format](#json-data-files-vs-typed-ts-objects) · [Email uniqueness](#email-uniqueness) · [Pinned prices](#pinned-prices-in-the-data-file) · [API client design](#api-client-design) · [API status assertions](#asserting-http-status-and-responsecode) · [Transport retry](#one-transport-level-retry) · [Cleanup](#cleanup-strategy) · [Synchronization](#synchronization-and-waiting) · [Assertion style](#assertion-style) · [Cart total](#how-the-cart-total-is-asserted) · [Parallelism](#parallelism-and-isolation) · [Projects](#one-project-or-several) · [Reporting and trace](#reporting-and-trace-settings) · [TypeScript strictness](#typescript-typing-approach) · [Ad blocking](#ad-blocking) · [Config](#configuration-source) · [Page object vs flow layer](#no-separate-flow-layer-yet)

---

## Locator strategy

- **Decision point:** how to identify elements on a site with no `data-testid` convention outside a
  few screens.
- **Options:**
  1. CSS/XPath written by hand - works everywhere, breaks on markup changes, unreadable in review.
  2. Text matching - reads well, but the site duplicates text (product cards render twice) and injects
     ad text into nodes.
  3. ARIA roles and accessible names - resilient and user-meaningful, but only where the site has
     real semantics (several anchors have no `href`, so no link role).
  4. The site's own `data-qa` hooks, wired through `testIdAttribute`.
- **Chosen:** a priority order - `getByTestId` for the screens that ship `data-qa`, then
  `getByRole`, then label/placeholder/name, then narrow semantic CSS (`#cart_info_table`,
  `tr[id^="product-"]`). Every card locator is scoped to `.productinfo`.
- **Why:** each layer is used where it is genuinely stable, so no single site change breaks the
  suite. **I'd choose differently if** the site had no test hooks at all: then role-first everywhere
  with CSS as a documented last resort, and the page objects would carry more comments explaining
  each CSS anchor.

## Page object granularity

- **Decision point:** one class per screen, per component, or a single "app" object.
- **Options:** one big object (fast to write, becomes a 600-line file nobody can review); one class
  per screen (11 small files, some duplication of the header); one class per component with screens
  composing them (best for heavy reuse, more indirection than this site needs).
- **Chosen:** one class per screen plus a `BasePage` for the shared header and navigation.
- **Why:** the site has eleven distinct screens and almost no cross-screen components beyond the
  header, which is exactly what `BasePage` is for. **I'd choose differently if** a component (a
  product grid, a filter panel) appeared on three or more screens: it would get its own class and the
  page objects would compose it.

## Where page objects get instantiated

- **Decision point:** who creates page objects - the test, a helper, or a fixture.
- **Options:** `new LoginPage(page)` in each test (explicit, but every test repeats setup and knows
  the constructor); a shared `pages` object built in a helper (one import, but a hidden dependency);
  a fixture per page object (typed, lazily created, no repeated setup).
- **Chosen:** one fixture per page object in `fixtures/fixtures.ts`; a test asks for `cartPage` and
  gets it.
- **Why:** the test's argument list becomes an honest statement of what it touches, and there is no
  setup boilerplate in the specs. **I'd choose differently if** a page object needed constructor
  arguments that vary per test (a tenant, a locale) - then it would be a factory fixture taking
  options.

## Component objects (not adopted)

- **Decision point:** whether to introduce a component layer for the header, the product card and the
  cart table.
- **Options:** component objects (reuse, more files); page objects with their own private locators
  (simpler, some duplication).
- **Chosen:** no component layer. `BasePage` covers the header; card and row locators live in the one
  page object that reads them.
- **Why:** with two readers of a card (listing and search results, which are the same page) a
  component layer would add a file without removing a duplicate. **I'd choose differently if** a
  second screen needed the same card markup - e.g. a wishlist.

## Fixtures and their scope

- **Decision point:** how to provide accounts, API client and page state, and at what scope.
- **Options:** `beforeEach` blocks (familiar, but repeated and easy to skip); plain helper functions
  (no lifecycle, so cleanup is manual); worker-scoped fixtures (fastest, shares one account across
  tests); test-scoped fixtures (isolated, more setup calls).
- **Chosen:** test-scoped fixtures for `registeredUser`, `loggedInUser`, `cartWithItems`,
  `apiClient` and every page object; an auto fixture for ad blocking and one for account tracking.
- **Why:** isolation beats speed on a shared demo site - one test's cleanup cannot break the next
  one, and a failed test still cleans up. **I'd choose differently if** the suite grew to hundreds of
  tests against a controllable environment, where a worker-scoped account and a seeded cart would be
  worth the coupling.

## JSON data files vs typed TS objects

- **Decision point:** where test data lives and how it is typed.
- **Options:** JSON files (easy to edit without touching code, no compile-time checking of field
  names); typed TS modules (`satisfies` checks fields at compile time, but editing data means editing
  code); a mix (JSON for records, TS for cases with logic).
- **Chosen:** JSON for all data, with narrow interfaces in the specs (`RegistrationData`,
  `LoginCase`, `PaymentData`) and one cast at the boundary.
- **Why:** the brief asks for data separated from implementation and the reviewer should be able to
  change a value without reading TypeScript; the interface keeps the code honest about the shape.
  **I'd choose differently if** the data grew cases with conditional logic (dynamic expectations):
  then typed TS factories would carry that logic better than JSON plus casts.

## Email uniqueness

- **Decision point:** how to guarantee a fresh customer email per test.
- **Options:** a fixed address (fails on the second run - the site keeps accounts); a counter file
  (shared state, breaks in parallel); a timestamp (collides when two workers start in the same
  millisecond); timestamp plus random suffix.
- **Chosen:** `<prefix>.<base36 timestamp>.<6 random chars>@example.com` in `utils/email.ts`.
- **Why:** collision-free across runs, workers and machines, sortable by time, and recognisable in
  the site's own user list if one ever escapes cleanup. **I'd choose differently if** the environment
  needed deterministic addresses (a seeded database): then an allocated range per worker.

## Pinned prices in the data file

- **Decision point:** the brief warns prices may change; the assertions need something to compare.
- **Options:** read everything from the API at runtime (no tripwire - a wrong price passes);
  hardcode prices only (clear, but drifts silently if the site changes); pin them and cross-check the
  UI against the API in the same test.
- **Chosen:** pinned expectations in `data/products.json`, compared against both the UI and the API
  response inside the same test.
- **Why:** a catalogue change fails with a visible diff instead of passing on stale data, and money is
  compared as parsed numbers, not strings. **I'd choose differently if** the catalogue changed
  weekly: then the data file would hold ids and keywords only, and the assertions would compare UI
  against API without a pinned price.

## API client design

- **Decision point:** how the tests talk to the API.
- **Options:** `request.get(...)` inline in specs (visible, but request shapes and the status quirk
  get repeated everywhere); a thin wrapper returning raw responses (some reuse, no typing); a typed
  client with one method per endpoint and a shared transport method.
- **Chosen:** `ApiClient` with one method per endpoint, typed responses, documented message constants
  and a single `send()` that handles form encoding, non-JSON bodies and the retry.
- **Why:** a contract change is one edit, and a spec cannot assert on a field that does not exist.
  **I'd choose differently if** the API were large enough to be generated - then an OpenAPI-generated
  client beats a hand-written one.

## Asserting HTTP status and responseCode

- **Decision point:** this API returns HTTP 200 for everything and puts the real outcome in the body.
- **Options:** assert only the body `responseCode` (matches behaviour, ignores the transport layer);
  assert only the HTTP status (would be meaningless - everything is 200); assert both.
- **Chosen:** both, in every API test, with a comment naming the divergence.
- **Why:** it documents the quirk in executable form and catches a change in either layer. **I'd
  choose differently if** the API were fixed to return real HTTP statuses: then the body check would
  become the secondary assertion.

## Transport-level retry

- **Decision point:** `socket hang up` appeared during full parallel runs against the shared host,
  never in isolation.
- **Options:** no retry (honest, but a dropped socket fails an unrelated test); retry everything
  (hides real defects); retry only transport errors.
- **Chosen:** up to three attempts (300 ms, 800 ms backoff) when the failure is a socket/transport
  error; a wrong `responseCode`, a 400/404 or a non-JSON body never retries.
- **Why:** the retry covers infrastructure noise without ever turning a wrong answer into a pass.
  **I'd choose differently if** the API were internal and stable: no retry at all, so any failure is
  signal.

## Cleanup strategy

- **Decision point:** accounts and orders created during the run must not accumulate.
- **Options:** leave them (pollutes a shared demo site); delete at the end of each test body (skipped
  when an assertion throws); delete in `afterEach` (works, but a crash before the hook leaves the
  account); delete in fixture teardown.
- **Chosen:** fixture teardown. `registeredUser` deletes its own account; `accountTracker` deletes
  anything a test registered through the UI. Both treat `404` as success and anything else as a
  failure.
- **Why:** teardown runs even when the test throws, and a real leak fails the run instead of passing
  quietly. **I'd choose differently if** cleanup were expensive (a slow API): then a nightly sweep
  keyed on the email prefix.

## Synchronization and waiting

- **Decision point:** how to know an action finished.
- **Options:** fixed sleeps (simple, slow, flaky); `waitForLoadState('networkidle')` (does not settle
  on this site - ads keep connections open); auto-waiting plus an assertion on the state the test
  needs.
- **Chosen:** no fixed waits anywhere; `domcontentloaded` for navigation plus explicit assertions
  (heading visible, URL query parameter, modal text, row detached).
- **Why:** every wait is tied to a state the test actually depends on, so a slow site makes the test
  wait and a broken site makes it fail with a meaningful message. **I'd choose differently if** a
  third-party widget had no observable completion signal - then a bounded `expect.poll` on that
  widget's output, never a bare sleep.

## Assertion style

- **Decision point:** what to assert, and where.
- **Options:** visibility checks only (fast, proves almost nothing); exact text everywhere (brittle
  against copy edits); business outcomes with exact text where the text *is* the contract.
- **Chosen:** business outcomes - the account exists in the API, the line totals add up, the charged
  amount matches the cart, the exact error sentence for negative cases.
- **Why:** an error message and a confirmation are the contract on those screens; a price is a number
  that must reconcile. **I'd choose differently if** the copy were localised or marketing-owned: then
  match on structure (an error region exists) plus one stable fragment.

## How the cart total is asserted

- **Decision point:** the cart page has no grand-total row; only checkout does.
- **Options:** assert only line totals on the cart (incomplete - the brief asks for the total);
  recompute the total from the displayed lines on the cart; add the products up in the test and trust
  that number.
- **Chosen:** recompute from the displayed line totals on the cart, then assert the checkout total
  row, then assert the amount the site itself puts on the confirmation invoice.
- **Why:** the total is verified against three independent renderings of the same money, and the last
  one is the server's own number. **I'd choose differently if** the cart gained a total row: the same
  helper would read it and the checkout comparison would stay.

## Parallelism and isolation

- **Decision point:** how many workers, and what state can be shared.
- **Options:** one worker (simple, slow, hides ordering bugs); full parallel (fast, can hammer a
  shared site); parallel with a cap.
- **Chosen:** `fullyParallel: true`, workers capped at 2 by default (`WORKERS` to override), every
  test creating its own account, no shared mutable files. Four workers produced dropped connections
  from the shared host without finishing faster, on a machine with one core.
- **Why:** tests are independent by construction, and the cap keeps the suite polite to a public demo
  site that other candidates use. **I'd choose differently if** the target were a dedicated test
  environment: raise the workers and let the CI machine decide.

## One project or several

- **Decision point:** how `playwright.config.ts` splits the suite.
- **Options:** a single project (simplest); one project per browser (needs three browser downloads,
  no benefit for a Chromium-only brief); one project per layer (`api`, `ui`).
- **Chosen:** two projects - `api` (no browser, its own base URL) and `ui` (Chromium, desktop
  viewport).
- **Why:** `npm run test:api` is then a genuinely browser-free suite that runs in seconds, and each
  layer can be run, timed and debugged on its own. **I'd choose differently if** cross-browser
  support were a requirement: a `browsers` axis would be added alongside the layer axis.

## Reporting and trace settings

- **Decision point:** what evidence a run leaves behind, and what it costs.
- **Options:** trace off (fastest, useless when it fails); trace always (complete, slow, large);
  `on-first-retry` (traces only what failed and was retried); screenshots and video on failure.
- **Chosen:** `list` + `html` + `json` reporters; `trace: 'on-first-retry'`,
  `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, retries `0` locally and `1` in CI.
- **Why:** local runs stay fast and readable, and CI produces a full trace for exactly the failures
  worth investigating, plus an HTML report a reviewer can open. **I'd choose differently if** a
  failure were hard to reproduce locally: set `TRACE`-style overrides and run that one test with
  tracing on.

## TypeScript typing approach

- **Decision point:** how much of the type system to use.
- **Options:** loose types (`any`, inline object literals) - fast to write, no protection; full
  strictness plus generated types - safest, more ceremony.
- **Chosen:** `strict: true`, `noImplicitOverride`, `noUnusedLocals`, `noUnusedParameters`,
  `resolveJsonModule`, explicit interfaces for every data shape and API response, `noEmit` with
  `tsc --noEmit` as the type gate.
- **Why:** most of the value lands where it matters here - API responses, page-object method
  signatures and the data files - and the compiler catches the mistakes that would otherwise appear
  as confusing runtime failures. **I'd choose differently if** the team preferred schema validation
  at runtime: Zod (or similar) parsing of API responses would add validation the compiler cannot.

## Ad blocking

- **Decision point:** the site embeds Google AdSense; ads inject markup inside product cards and can
  overlay the page.
- **Options:**
  1. Tolerate ads and dismiss overlays per test - brittle, slow, and product text is still polluted
     (`"Soft Stretch JeansJeans variety"`, plus a new `role="link"` element inside the product `<p>`).
  2. Assert around the pollution (regex on names, filters on injected nodes) - tests the ad, not the
     shop.
  3. Block ad/tracker hosts at the network layer, once per context.
- **Chosen:** block ad and tracker hosts in an auto fixture (`utils/ads.ts`), with
  `dismissAdOverlays()` as a fallback when blocking is disabled.
- **Why:** it makes the page under test deterministic and the product assertions meaningful, at the
  cost of not testing the ad-funded experience - which is not what the brief asks about. **I'd choose
  differently if** ad delivery were part of the product (revenue reporting, ad-slot tests): then ads
  stay on and the ad container gets its own page object and assertions.

## Configuration source

- **Decision point:** where base URL, timeouts, workers and flags come from.
- **Options:** hardcoded in the config (simple, not portable); `process.env` read inline (portable,
  untyped, scattered); a typed `env` module with defaults and validation.
- **Chosen:** `utils/env.ts` with defaults, type coercion, and fail-fast URL validation; `.env.example`
  documents every key; `.env` is git-ignored.
- **Why:** a fresh clone runs with no configuration, CI overrides what it needs, and a typo in
  `BASE_URL` fails in one second instead of timing out in every test. **I'd choose differently if**
  the suite needed per-environment profiles (dev/stage/prod): a `config/env.<name>.ts` per profile,
  selected by one variable.

## No separate flow layer (yet)

- **Decision point:** whether to add a "flows" or "steps" layer between page objects and tests (e.g.
  `registerCustomer()`, `checkoutWith(items)`).
- **Options:** flows layer (less repetition across specs, one more indirection); scenarios written in
  the specs (explicit, slightly repetitive).
- **Chosen:** no flows layer. Shared setup lives in fixtures (`cartWithItems`), and each spec reads as
  the user journey it tests.
- **Why:** with five scenarios the repetition is small, and an interviewer can follow a spec top to
  bottom without jumping through two abstractions. **I'd choose differently if** the same long journey
  appeared in three or more specs - then a flow module would remove real duplication, and
  `EXTENDING.md` describes where it would go.
