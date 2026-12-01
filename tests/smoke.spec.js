// Every calculator: loads cleanly, computes with defaults, and survives bad input.
const { test, expect } = require('@playwright/test');
const { calculators, openPage, clickCalculate, mainText, BAD_OUTPUT } = require('./helpers');

// Inputs that have no default value on the page and must be set before Calculate is enabled.
const PREFILL = {
  'gst-calculator.html': { dueDate: '2026-10-20', filingDate: '2026-10-30' },
};

async function prefill(page, file) {
  for (const [id, v] of Object.entries(PREFILL[file] || {})) await page.locator('#' + id).fill(v);
}

for (const [file, { fn, num }] of Object.entries(calculators)) {
  test.describe(file, () => {
    test('loads with title, H1 and no JS errors', async ({ page }) => {
      const errors = await openPage(page, file);
      await expect(page).toHaveTitle(/\S/);
      await expect(page.locator('h1').first()).toBeVisible();
      expect(errors, errors.join('\n')).toEqual([]);
    });

    for (const f of fn) {
      test(`${f}() computes a result with default inputs`, async ({ page }) => {
        const errors = await openPage(page, file);
        await prefill(page, file);
        expect(await clickCalculate(page, f), 'Calculate must be enabled with default inputs').toBe('clicked');
        await page.waitForTimeout(150);
        const after = await mainText(page);
        expect(after).not.toMatch(BAD_OUTPUT);
        expect(after).toMatch(/₹\s?[\d,]+|\d+(\.\d+)?\s?%/);
        expect(errors, errors.join('\n')).toEqual([]);
      });

      if (num.length) {
        for (const [label, value] of [['empty', ''], ['zero', '0'], ['negative', '-5000'], ['huge', '1e15'], ['text', 'abc']]) {
          test(`${f}() handles ${label} inputs without NaN/Infinity or crashes`, async ({ page }) => {
            const errors = await openPage(page, file);
            page.on('dialog', (d) => d.dismiss()); // some pages use alert() for validation
            await prefill(page, file);
            for (const id of num) {
              const el = page.locator(`#${id}`);
              if (await el.isVisible().catch(() => false)) await el.fill(value).catch(() => {});
            }
            // Either the page blocks the input (button disabled / message shown) or it computes safely.
            await clickCalculate(page, f);
            await page.waitForTimeout(150);
            expect(await mainText(page)).not.toMatch(BAD_OUTPUT);
            expect(errors, errors.join('\n')).toEqual([]);
          });
        }
      }
    }
  });
}

// Ad blockers and flaky networks can stop Chart.js loading from the CDN.
// The calculators must still work (results shown, no JS errors); only the chart is missing.
const CHART_PAGES = ['budget-planner.html', 'capital-gains.html', 'educational-loan.html', 'epf-calculators.html',
  'gst-calculator.html', 'income-tax.html', 'personal-loan.html', 'retirement.html', 'sip.html'];

test.describe('works when Chart.js is blocked', () => {
  for (const file of CHART_PAGES) {
    test(file, async ({ page }) => {
      const errors = await openPage(page, file, { blockCdn: true });
      await page.waitForLoadState('load');
      await prefill(page, file);
      expect(await clickCalculate(page, calculators[file].fn[0])).toBe('clicked');
      await page.waitForTimeout(1500); // some pages write results in a setTimeout
      const text = await mainText(page);
      expect(text).not.toMatch(BAD_OUTPUT);
      expect(text).toMatch(/₹\s?[\d,]+|\d+(\.\d+)?\s?%/);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});
