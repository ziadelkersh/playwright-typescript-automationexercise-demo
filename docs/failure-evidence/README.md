# What a failing run leaves behind

These artifacts came from one deliberately failing run, produced by temporarily changing an
expected heading in a scratch spec:

```ts
await productsPage.openProducts();
await expect(productsPage.allProductsHeading).toHaveText('All Productz'); // real text: "All Products"
```

The run used `--trace on`, which is the local override for `trace: 'on-first-retry'` in
`playwright.config.ts`. The scratch spec was deleted afterwards; the artifacts are kept as evidence
of the diagnostics the configuration produces.

| File | What it is |
| --- | --- |
| `failure-screenshot.png` | Full-page screenshot at the moment of failure (`screenshot: 'only-on-failure'`) |
| `failure-video.webm` | Recording of the whole test (`video: 'retain-on-failure'`) |
| `trace.zip` | Playwright trace: actions, DOM snapshots before/after, network, console |
| `error-context.md` | The page snapshot and error text attached to the HTML report |

Open the trace with:

```bash
npx playwright show-trace docs/failure-evidence/trace.zip
```

The failure message names the assertion, the expected value, the received value and the locator -
which is the point: a failure should say what broke without anyone re-running the test.
