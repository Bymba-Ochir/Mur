import { test, expect } from './fixtures';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

// Safari on an iPhone enlarges the page when a field with smaller text is tapped.
for (const path of ['/listings', '/clinics', '/assistant', '/report-lost']) {
  test(`${path} has no field below 16px on a touch screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('main :is(input, select, textarea)').first()).toBeAttached();
    const small = await page.locator('input, select, textarea').evaluateAll(fields => fields
      .filter(field => parseFloat(getComputedStyle(field).fontSize) < 16).map(field => field.id || field.className));
    expect(small).toEqual([]);
  });
}
