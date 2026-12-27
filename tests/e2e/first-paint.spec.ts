import { expect, test } from './fixtures';

const FACEBOOK = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]';

test.describe('before any script has run', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  for (const path of ['/report-lost', '/report-found']) {
    test(`${path} already shows its form, locked`, async ({ page }) => {
      await page.goto(path);
      const form = page.locator('form.pet-form');
      await expect(form).toHaveAttribute('inert', '');
      await expect(form.locator('.species-option')).toHaveCount(3);
      await expect(form.locator('.species-option').first()).toBeVisible();
      await expect(form.locator('#pet-color')).toBeDisabled();
    });
  }

  test('a link to one of my pets does not flash the guest form', async ({ page }) => {
    await page.goto('/report-lost?myPetId=50000000-0000-4000-8000-000000000021');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('form.pet-form')).toHaveCount(0);
  });

  test('clinics already say whether they are open', async ({ page }) => {
    await page.goto('/clinics');
    await expect(page.locator('.clinic-card .opening:not(.unknown)').first()).toHaveText(/\d{2}:\d{2}/);
  });

  test.describe('inside Facebook', () => {
    test.use({ userAgent: FACEBOOK });
    test('the guest form does not flash before signing in', async ({ page }) => {
      await page.goto('/report-lost');
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('form.pet-form')).toHaveCount(0);
    });
  });
});

test('only the parts of the fonts that Mongolian text needs are loaded ahead', async ({ request }) => {
  const { link } = (await request.get('/clinics')).headers();
  expect(link.match(/as="?font/g)).toHaveLength(4);
});

test('a dark page never turns light while it starts', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mur-theme', 'dark');
    const store = window as unknown as { themes: string[] };
    store.themes = [];
    new MutationObserver(() => {
      const theme = document.documentElement?.dataset.theme;
      if (theme) store.themes.push(theme);
    }).observe(document, { attributes: true, attributeFilter: ['data-theme'], subtree: true });
  });
  await page.goto('/report-lost');
  // Unlocked means that the page's scripts have started.
  await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
  expect(new Set(await page.evaluate(() => (window as unknown as { themes: string[] }).themes))).toEqual(new Set(['dark']));
});

for (const path of ['/report-lost', '/clinics']) {
  test(`${path} does not move while it loads`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
      const store = window as unknown as { moved: number };
      store.moved = 0;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) store.moved += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator('form.pet-form:not([inert]), .clinic-card').first()).toBeVisible();
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeLessThan(0.02);
  });
}
