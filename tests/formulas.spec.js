// Formula accuracy: fixed inputs -> page output compared with an independent calculation.
const { test, expect } = require('@playwright/test');
const { openPage, clickCalculate, num, near, mainText, BAD_OUTPUT } = require('./helpers');

/** Fill inputs ({id: value}; selects and checkboxes handled), click Calculate, return JS errors. */
async function run(page, file, fn, inputs) {
  const errors = await openPage(page, file);
  page.on('dialog', (d) => d.dismiss());
  for (const [id, value] of Object.entries(inputs)) {
    const el = page.locator('#' + id);
    const tag = await el.evaluate((e) => e.tagName + ':' + (e.type || ''));
    if (tag.startsWith('SELECT')) await el.selectOption(String(value));
    else if (tag.endsWith('checkbox')) await el.setChecked(Boolean(value));
    else await el.fill(String(value));
  }
  expect(await clickCalculate(page, fn), 'Calculate button should be enabled').toBe('clicked');
  await page.waitForTimeout(150);
  expect(await mainText(page)).not.toMatch(BAD_OUTPUT);
  return errors;
}

// ---- reference formulas (written from the textbook definitions, not copied from the site) ----
const emi = (P, annualPct, months) => {
  const r = annualPct / 1200;
  return (P * r * (1 + r) ** months) / ((1 + r) ** months - 1);
};
const sipFV = (P, annualPct, months) => {
  const i = annualPct / 1200;
  return P * (((1 + i) ** months - 1) / i) * (1 + i); // payments at start of each month
};

test.describe('Loans', () => {
  test('EMI calculator: ₹10L @ 8.5% for 5 years', async ({ page }) => {
    await run(page, 'emi-calculator.html', 'calcEMI', { loanAmount: 1000000, interestRate: 8.5, loanTenure: 5 });
    near(await num(page, '#emiOut'), emi(1000000, 8.5, 60)); // ≈ ₹20,517
  });

  test('Home loan: ₹50L @ 8.5% for 20 years', async ({ page }) => {
    await run(page, 'home-loan.html', 'calcEMI', { loanAmount: 5000000, interestRate: 8.5, tenure: 20 });
    near(await num(page, '#emiResult'), emi(5000000, 8.5, 240)); // ≈ ₹43,391
  });

  test('Car loan: ₹8L @ 9.5% for 5 years', async ({ page }) => {
    await run(page, 'car-loan.html', 'calculateCarLoan', { loanAmount: 800000, interestRate: 9.5, tenure: 5 });
    near(await num(page, '#fvOut'), emi(800000, 9.5, 60));
  });

  test('Personal loan: ₹5L @ 12% for 3 years shows the right EMI', async ({ page }) => {
    await run(page, 'personal-loan.html', 'calcPersonalLoan', { personalLoanAmount: 500000, personalLoanRate: 12, personalLoanTenure: 3 });
    const expected = Math.round(emi(500000, 12, 36)).toLocaleString('en-IN'); // 16,607
    await expect(page.locator('#personalLoanResult')).toContainText(expected, { timeout: 5000 });
  });
});

test.describe('Investments', () => {
  test('SIP: ₹5,000/month @ 12% for 5 years', async ({ page }) => {
    await run(page, 'sip.html', 'calcSIP', { monthlyInvestment: 5000, returnRate: 12, tenure: 5 });
    near(await num(page, '#fvOut'), sipFV(5000, 12, 60)); // ≈ ₹4,12,431
  });

  test('Lumpsum: ₹1L @ 12% for 10 years', async ({ page }) => {
    await run(page, 'lumpsum.html', 'calcLumpsum', { principal: 100000, rate: 12, years: 10 });
    near(await num(page, '#fvOut'), 100000 * 1.12 ** 10); // ≈ ₹3,10,585
  });

  test('CAGR: ₹1L → ₹3,10,585 in 10 years is 12%', async ({ page }) => {
    await run(page, 'cagr-calculator.html', 'calcCAGR', { initialValue: 100000, finalValue: 310585, years: 10 });
    near(await num(page, '#cagrOut'), 12, 0.01);
  });

  test('CAGR reverse: ₹1L @ 12% for 10 years', async ({ page }) => {
    await run(page, 'cagr-calculator.html', 'calcReverse', { revInitial: 100000, revCagr: 12, revYears: 10 });
    near(await num(page, '#revFvOut'), 100000 * 1.12 ** 10);
  });

  test('Step-up SIP: ₹10,000/month, +10%/year, 12%, 15 years', async ({ page }) => {
    await run(page, 'step-up-sip.html', 'calculateStepUp', { monthly: 10000, stepup: 10, rate: 12, years: 15 });
    const i = 0.01;
    let start = 0, end = 0, P = 10000;
    for (let y = 0; y < 15; y++) {
      for (let m = 0; m < 12; m++) { start = (start + P) * (1 + i); end = end * (1 + i) + P; }
      P *= 1.1;
    }
    const got = await num(page, '#fvOut');
    // Either start- or end-of-month convention is acceptable; it must match one of them.
    expect(Math.min(Math.abs(got - start), Math.abs(got - end)), `got ${got}, start ${start}, end ${end}`).toBeLessThan(Math.max(2, start * 0.0005));
  });

  test('SWP: ₹15,000/month for 15 years withdraws ₹27,00,000 in total', async ({ page }) => {
    await run(page, 'swp-calculator.html', 'calcSWP', { corpus: 2500000, rate: 10, withdrawal: 15000, years: 15 });
    near(await num(page, '#totalWithdrawn'), 15000 * 180);
  });

  test('Inflation: ₹10L at 6% for 10 years', async ({ page }) => {
    await run(page, 'inflation-calculator.html', 'calculateInflation', { currentAmount: 1000000, inflationRate: 6, years: 10 });
    const t = (await page.locator('main').innerText()).replace(/,/g, '');
    // Future cost ₹17,90,848 or present value ₹5,58,395 must be shown.
    expect(t).toMatch(/17908[45]\d|558394|558395/);
  });

  test('Compound interest: ₹1L @ 5%, monthly compounding, 3 years', async ({ page }) => {
    await run(page, 'compound-interest.html', 'calcCI', { ciPrincipal: 100000, ciRate: 5, ciYears: 3, ciMonths: 0, ciFrequency: 12 });
    near(await num(page, '#ciAmountOut'), 100000 * (1 + 0.05 / 12) ** 36);
  });
});

test.describe('Deposits & small savings', () => {
  test('FD: ₹1L @ 6% for 1 year (quarterly compounding)', async ({ page }) => {
    await run(page, 'fixed-deposit.html', 'calcFD', { fdPrincipal: 100000, fdRate: 6, fdYears: 1, fdMonths: 0, interestType: 'compound' });
    near(await num(page, '#fdMaturityOut'), 100000 * 1.015 ** 4); // ≈ ₹1,06,136
  });

  test('FD simple interest: ₹1L @ 6% for 2 years', async ({ page }) => {
    await run(page, 'fixed-deposit.html', 'calcFD', { fdPrincipal: 100000, fdRate: 6, fdYears: 2, fdMonths: 0, interestType: 'simple' });
    near(await num(page, '#fdMaturityOut'), 112000);
  });

  test('RD: ₹5,000/month @ 6% for 12 months (quarterly compounding)', async ({ page }) => {
    await run(page, 'recurring-deposit.html', 'calcRD', { rdMonthly: 5000, rdRate: 6, rdYears: 1, rdMonths: 0 });
    let m = 0;
    for (let k = 12; k >= 1; k--) m += 5000 * (1 + 0.06 / 4) ** (4 * k / 12); // bank convention
    near(await num(page, '#rdMaturityOut'), m); // ≈ ₹61,976
  });

  test('PPF: ₹1.5L/year @ 7.1% for 15 years', async ({ page }) => {
    await run(page, 'ppf.html', 'calcPPF', { annualInvestment: 150000, tenure: 15, interestRate: 7.1 });
    near(await num(page, '#ppfMaturityOut'), 150000 * ((1.071 ** 15 - 1) / 0.071) * 1.071); // ≈ ₹40,68,209
  });

  test('SSY: ₹1.5L/year @ 8.2% (15 years deposits, 21-year maturity)', async ({ page }) => {
    await run(page, 'ssy-calculator.html', 'calculateSSY', { yearly: 150000, ssyRate: 8.2 });
    let b = 0;
    for (let y = 1; y <= 21; y++) { if (y <= 15) b += 150000; b *= 1.082; }
    near(await num(page, '#fvOut'), b); // ≈ ₹71,82,119
  });
});

test.describe('Tax & salary', () => {
  test('GST: ₹10,000 + 18% = ₹11,800', async ({ page }) => {
    await run(page, 'gst-tax.html', 'calculateGST', { amount: 10000, gstRate: 18, mode: 'add', supply: 'intra' });
    near(await num(page, '#fvOut'), 11800);
  });

  test('GST: removing 18% from ₹11,800 leaves ₹10,000', async ({ page }) => {
    await run(page, 'gst-tax.html', 'calculateGST', { amount: 11800, gstRate: 18, mode: 'remove', supply: 'intra' });
    expect((await page.locator('main').innerText()).replace(/,/g, '')).toMatch(/10000(\.00)?\b/);
  });

  test('GST: 40% slab on ₹10,000 = ₹14,000', async ({ page }) => {
    await run(page, 'gst-tax.html', 'calculateGST', { amount: 10000, gstRate: 40, mode: 'add', supply: 'inter' });
    near(await num(page, '#fvOut'), 14000);
  });

  test('HRA: least of three rules (metro) = ₹1,20,000/year', async ({ page }) => {
    await run(page, 'hra.html', 'calcHRA', { basicSalary: 50000, hraReceived: 20000, rentPaid: 15000, metroCity: 'yes' });
    const v = await num(page, '#exemptionOut');
    expect([10000, 120000], `exemption ${v}`).toContain(Math.round(v)); // monthly or annual
  });

  test('Gratuity: ₹75,000 for 10.5 years (rounds up to 11)', async ({ page }) => {
    await run(page, 'gratuity.html', 'calcGratuity', { basicDA: 75000, yearsService: 10.5, isContract: false });
    near(await num(page, '#gratuityOut'), (15 / 26) * 75000 * 11); // ≈ ₹4,75,962
  });

  test('Income tax new regime FY 2026-27: ₹12.75L salary → nil tax (87A rebate)', async ({ page }) => {
    await run(page, 'income-tax.html', 'calcTax', { taxRegime: 'new', financialYear: 'fy2026', ageGroup: 'below60', grossSalary: 1275000, otherIncome: 0 });
    expect(await num(page, '#taxHeadline')).toBe(0);
  });

  test('Income tax new regime FY 2026-27: ₹15L salary → ₹97,500', async ({ page }) => {
    await run(page, 'income-tax.html', 'calcTax', { taxRegime: 'new', financialYear: 'fy2026', ageGroup: 'below60', grossSalary: 1500000, otherIncome: 0 });
    // taxable 14.25L: 4-8L 5% (20,000) + 8-12L 10% (40,000) + 12-14.25L 15% (33,750) = 93,750 + 4% cess
    near(await num(page, '#taxHeadline'), 97500);
  });

  test('GST late filing penalty produces a result once dates are entered', async ({ page }) => {
    await run(page, 'gst-calculator.html', 'calculateGSTPenalty', {
      turnover: 'below1_5cr', taxLiabilityCGST: 5000, taxLiabilitySGST: 5000, dueDate: '2026-10-20', filingDate: '2026-10-30',
    });
    await expect(page.locator('#totalOut')).toContainText(/\d/);
  });
});
