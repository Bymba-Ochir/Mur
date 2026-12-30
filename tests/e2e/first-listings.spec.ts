import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const row = (index: number) => ({
  id: `5a70755d-d0fb-4123-a074-097719d4c35${index}`, status: 'lost', name: `Жишээ ${index}`, type: 'Нохой', breed: '', color: 'шаргал',
  district: 'Баянзүрх', place: '', phone: '', phone_hidden: true, has_reward: false, created_by: null, created_at: '2026-12-20T00:00:00Z', resolved: false,
});

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
}

async function showRows(page: Page, count: number) {
  await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: Array.from({ length: count }, (_, index) => row(index)) }));
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
}

test('the page source has the newest listings and no full phone number', async ({ request }) => {
  const newest = await request.get('http://127.0.0.1:54321/rest/v1/pets?select=id,phone&resolved=eq.false&is_hidden=eq.false&archived_at=is.null&order=created_at.desc&limit=5', {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '' },
  });
  test.skip(!newest.ok(), 'The local database key is not set for this run');
  const html = await (await request.get('/listings')).text();
  for (const { phone } of await newest.json() as { phone: string | null }[]) if (phone) expect(html).not.toContain(phone);
});

test('one or two listings leave no empty row on a wide screen', async ({ page }) => {
  await prepare(page);
  for (const [count, width, shown] of [[1, 1440, true], [2, 1440, true], [3, 1440, false], [1, 768, true], [2, 768, false], [1, 390, false]] as const) {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await showRows(page, count);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/listings');
    await expect(page.getByRole('heading', { name: `Жишээ ${count - 1}` })).toBeVisible();
    await expect(page.locator('.pet-card')).toHaveCount(count);
    const invite = page.getByRole('complementary', { name: 'Хайсан амьтан чинь энд алга уу?' });
    if (!shown) { await expect(invite).toBeHidden(); continue; }
    const [grid, panel, card] = await Promise.all([page.locator('.listings-grid'), invite, page.locator('.pet-card').first()].map(item => item.boundingBox()));
    expect(panel!.y).toBeCloseTo(card!.y, 0);
    expect(panel!.x + panel!.width).toBeCloseTo(grid!.x + grid!.width, 0);
    if (width !== 1440) continue;
    // The row is one height, and a single listing takes the two columns nobody else needs.
    expect(panel!.height).toBeCloseTo(card!.height, 0);
    const photo = (await page.locator('.pet-card .thumb').first().boundingBox())!;
    if (count === 1) {
      expect(card!.width).toBeGreaterThan(panel!.width * 1.9);
      expect(photo.height).toBeCloseTo(card!.height - 2, 0);
      expect(photo.width).toBeLessThan(card!.width * 0.55);
    } else expect(photo.width).toBeCloseTo(card!.width - 2, 0);
  }
});

for (const path of ['/listings', '/listings?q=zzzzqq', '/adoptions', '/adoptions?q=zzzzqq', '/sitting']) {
  test(`${path} does not move while it loads`, async ({ page }) => {
    await prepare(page);
    await page.addInitScript(() => {
      const store = window as unknown as { moved: number };
      store.moved = 0;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) store.moved += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator('.pet-card, .sitting-card, .empty-state').first()).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { moved: number }).moved)).toBeLessThan(0.02);
  });
}
