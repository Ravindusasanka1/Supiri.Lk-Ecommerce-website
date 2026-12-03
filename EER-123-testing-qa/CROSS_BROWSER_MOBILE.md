# Cross-Browser & Mobile Verification (EER-123)

Automated Playwright verification of the Supiri.Lk storefront across three browser
engines and six viewport sizes.

## Result

| Metric | Value |
| --- | --- |
| Run date | 2026-12-03 |
| Base commit | `7113587` (`main`) |
| Command | `npx playwright test --workers=1` |
| Total tests | 270 |
| Passed | **267** |
| Failed | **0** |
| Skipped | 3 (intentional, see below) |
| Duration | 19.4 min |

The suite is green. Exit code `0`.

## What is covered

**Engines** (Playwright-bundled builds):

- Chromium
- Firefox
- WebKit

**Viewports:**

| Name | Size | Touch |
| --- | --- | --- |
| phone-360 | 360 x 640 | yes |
| phone-390 | 390 x 844 | yes |
| phone-414 | 414 x 896 | yes |
| tablet-768 | 768 x 1024 | yes |
| laptop-1366 | 1366 x 768 | no |
| desktop-1920 | 1920 x 1080 | no |

**Pages:** `index.html`, `shop.html`, `product.html?id=1`, `cart.html`,
`wishlist.html`, `size-finder.html`, `admin-login.html`.

**Suites:**

| Spec | What it asserts | Tests |
| --- | --- | --- |
| `smoke.spec.js` | Each page returns HTTP < 400, renders a visible heading/header/form, and raises no uncaught JS errors. Failed resource loads (images, fonts, favicon) are recorded as annotations, not failures. | 126 |
| `layout.spec.js` | `document.documentElement.scrollWidth <= window.innerWidth + 1` at every viewport, i.e. no horizontal overflow. On failure it reports the offending elements. | 126 |
| `interaction.spec.js` | Mobile menu toggles open; adding a product from the PDP writes to `supiriCart`; the wishlist heart persists across a reload and renders on `wishlist.html`. | 18 |

## Defect found and fixed: mobile horizontal overflow

The first full run failed **54** layout tests: every page was exactly 12px wider
than the viewport at phone widths (360 -> 372, 390 -> 402, 414 -> 426).

Root cause: Bootstrap's `.row.g-5` sets a `3rem` gutter, which produces `-24px`
side margins on the row, while `.container` only has `12px` padding. The row
therefore extended 12px past each edge.

Fix (`css/style.css`, inside the existing `max-width: 575.98px` block):

```css
.row.g-5 { --bs-gutter-x: 1.5rem; }
```

This matches the row margins to the container padding. Vertical spacing from
`g-5` is unchanged and nothing above 575.98px is affected.

- Commit: `d572592 [EER-123] fix: keep g-5 rows inside the phone viewport`
- Merged to `main` via PR #26 (`ade5baf`)

## Skipped tests

Three tests are skipped by design: `interaction desktop-1366 > mobile menu opens`
(one per engine). At 1366px the navbar toggler is not rendered because the full
menu is already visible, so the test calls `test.skip()` with the reason
"desktop shows the full menu". This is expected behaviour, not missing coverage.

## Environmental instability

An earlier run on `73231ea` recorded two WebKit failures:

```text
browserType.launch: Target page, context or browser has been closed
[pid=...] <process did exit: exitCode=3236495362, signal=null>
```

These are browser **process launch** failures, not assertion failures — WebKit
died before any page loaded. They did not reproduce: the final run executed all
90 WebKit tests with zero failures, and an isolated 21-test WebKit run also
passed. No retries are configured in `playwright.config.js`, so the green result
above is a first-attempt result.

If this recurs on other machines, a single retry scoped to the WebKit project is
acceptable **for launch failures only**. Retries must never be used to mask a
real assertion or layout failure, and any retry policy must be stated in this
document.

## Not covered — manual verification still required

Playwright emulation is **not** a real device. The following remain unverified:

1. **Real iOS Safari** — iPhone hardware, including safe-area insets and Safari
   chrome resizing.
2. **Real Android Chrome** — device pixel ratios and vendor keyboard behaviour.
3. **Post-login admin pages** — only `admin-login.html` is covered. `admin.html`,
   `dashboard`, `inventory`, `orders`, `products`, `customers`, `settings` and
   `payments` are not exercised because they require authentication and a live
   API.
4. **Physical touch gestures** — pinch-zoom, swipe, long-press, momentum
   scrolling. The interaction tests only use synthetic taps.
5. **Backend integration** — tests run against a static file server
   (`static-server.js`) on `127.0.0.1:5503`. No Firebase auth, MongoDB or Stripe
   endpoints are involved.

## Reproducing

```powershell
cd EER-123-testing-qa
npm install
npx playwright install
npx playwright test --workers=1
```

`--workers=1` is recommended on this machine: parallel browser launches proved
unstable under load. The HTML report is written to `playwright-report/`
(gitignored).
