// Shared helpers for MoneyMindTool calculator tests.
const { expect } = require('@playwright/test');
const calculators = require('./calculators.json');

const BAD_OUTPUT = /\bNaN\b|Infinity|undefined|\[object Object\]/;

/** Open a page and record JS errors raised by the site's own code. */
async function openPage(page, file, { blockCdn = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location().url || '';
    // Third-party scripts (ads, analytics, fonts) fail offline; only our own origin counts.
    if (!url || url.startsWith('http://127.0.0.1')) errors.push(m.text());
  });
  // Block third-party requests (ads, analytics, fonts) so tests are fast and deterministic,
  // but let JS libraries from public CDNs (Chart.js etc.) load because calculators depend on them.
  const external = blockCdn
    ? /^https?:\/\/(?!127\.0\.0\.1)/
    : /^https?:\/\/(?!127\.0\.0\.1|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com)/;
  await page.route(external, (r) => r.abort());
  await page.goto('/' + file, { waitUntil: 'domcontentloaded' });
  return errors;
}

/**
 * Click the page's primary Calculate button (the one wired to `fn`).
 * Returns 'disabled' when the page has disabled it (its own validation rejected the input).
 */
async function clickCalculate(page, fn) {
  const btn = page.locator(`button[onclick^="${fn}("]`).first();
  await btn.scrollIntoViewIfNeeded();
  if (await btn.isDisabled()) return 'disabled';
  await btn.click();
  return 'clicked';
}

/** Visible text of the calculator area, used to look for NaN/Infinity leaks. */
async function mainText(page) {
  return (await page.locator('main').first().innerText()).replace(/\s+/g, ' ');
}

/** Read a ₹/number value from an element, e.g. "₹1,23,456.78" -> 123456.78 */
async function num(page, selector) {
  const loc = page.locator(selector).first();
  // Several calculators show a short loading state and write the result in a setTimeout.
  await expect(loc).toContainText(/\d/, { timeout: 5000 });
  const t = await loc.innerText();
  const m = t.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  if (!m) throw new Error(`No number in ${selector}: "${t}"`);
  return parseFloat(m[0]);
}

/** Assert a value is within a relative/absolute tolerance (rounding on the page). */
function near(actual, expected, tol = 1) {
  expect(Math.abs(actual - expected), `expected ≈${expected}, got ${actual}`).toBeLessThanOrEqual(
    Math.max(tol, Math.abs(expected) * 0.0005)
  );
}

module.exports = { calculators, openPage, clickCalculate, mainText, num, near, BAD_OUTPUT };
