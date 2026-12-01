# Calculator end-to-end tests (Playwright)

```bash
npm install
npx playwright install chromium   # first time only
npm test                          # all tests (desktop + mobile smoke)
npm run test:smoke                # smoke + input-validation only
npm run report                    # open the HTML report
```

The suite starts a local server (`python3 -m http.server 4173`) automatically.

| File | What it checks |
|---|---|
| `smoke.spec.js` | Every calculator in `calculators.json`: page loads with a title, H1 and no JS errors; Calculate works with default inputs; empty, zero, negative, huge and text inputs never show NaN/Infinity/undefined or crash. Runs on desktop and on a Pixel 7 viewport. |
| `formulas.spec.js` | 25 accuracy checks against independently written formulas: EMI (EMI, home, car, personal loan), SIP, lumpsum, CAGR and reverse CAGR, step-up SIP, SWP, inflation, compound interest, FD (compound and simple), RD, PPF, SSY, GST add/remove/40% slab, HRA, gratuity, income tax (new regime FY 2026-27), GST late-filing penalty. |

`calculators.json` lists each calculator page, its Calculate function and its number inputs. Regenerate it when a calculator is added.

When a rate or tax rule changes (Budget, small-savings quarter), update the expected value in `formulas.spec.js` in the same PR as the calculator change.
