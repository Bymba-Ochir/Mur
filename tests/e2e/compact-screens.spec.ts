import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('a phone clinic card starts short and opens in place', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-21T12:00:00+08:00'));
  await page.goto('/clinics');
  const card = page.locator('.clinic-card').filter({ has: page.locator('.opening.open') }).first();
  await expect(card.locator('.phone-list a').first()).toBeVisible();
  for (const hidden of ['.services', '.clinic-source']) await expect(card.locator(hidden)).toBeHidden();
  expect((await card.boundingBox())!.height).toBeLessThan(400);

  const more = card.getByRole('button', { name: 'Дэлгэрэнгүй' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  // The page slides in; clicking a moving button makes Playwright scroll it on its own.
  await page.evaluate(() => Promise.all(document.getAnimations().map(item => item.finished.catch(() => null))));
  const before = (await more.boundingBox())!.y;
  await more.click();
  const less = card.getByRole('button', { name: 'Хураах' });
  await expect(less).toHaveAttribute('aria-expanded', 'true');
  expect((await less.boundingBox())!.y).toBeCloseTo(before, 0);
  await expect(card.locator('.clinic-facts dd').first()).toBeVisible();
  await expect(card.locator('.services')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await less.click();
  await expect(card.locator('.services')).toBeHidden();
});

test('a phone keeps the written hours when open or closed cannot be worked out', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/clinics');
  await expect(page.locator('.opening').first()).toBeVisible();
  const more = page.getByRole('button', { name: 'Илүү үзэх' });
  while (await more.count()) await more.click();
  const unknown = page.locator('.clinic-card').filter({ hasNot: page.locator('.opening') });
  expect(await unknown.count()).toBeGreaterThan(0);
  for (const card of await unknown.all()) {
    await expect(card.locator('.clinic-facts > div').nth(1)).toBeVisible();
    await expect(card.locator('.clinic-facts > div').first()).toBeHidden();
  }
});

test('a computer shows the whole clinic card without a button', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/clinics');
  const card = page.locator('.clinic-card').first();
  await expect(card.locator('.services')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Дэлгэрэнгүй' })).toBeHidden();
});

test('clinics start in the upper half of a computer screen', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/clinics');
  const card = page.locator('.clinic-card').first();
  await expect(card.locator('.opening')).toBeVisible();
  expect((await card.boundingBox())!.y).toBeLessThan(470);
  await expect(page.locator('.data-notice p')).toBeVisible();
  expect((await page.locator('.data-notice').boundingBox())!.height).toBeLessThan(60);
});

test('phone clinic buttons fit on one line and calling stands out', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/clinics');
  const card = page.locator('.clinic-card').first();
  for (const button of await card.locator('.clinic-actions .btn-base').all()) expect((await button.boundingBox())!.height).toBeLessThan(50);
  const background = (selector: string) => card.locator(selector).first().evaluate(element => getComputedStyle(element).backgroundColor);
  expect(await background('.phone-list a')).toBe('rgb(74, 61, 224)');
  expect(await background('.clinic-actions .btn-base:last-child')).toBe('rgba(0, 0, 0, 0)');
});

test('page labels share one look and the report form lines up with its title', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const looks = new Set<string>();
  for (const path of ['/listings', '/clinics', '/adoptions', '/sitting']) {
    await page.goto(path);
    looks.add(await page.locator('.page-header .eyebrow').evaluate(element => {
      const { fontFamily, fontSize, color, backgroundColor, padding } = getComputedStyle(element);
      return [fontFamily, fontSize, color, backgroundColor, padding].join('|');
    }));
  }
  expect([...looks]).toHaveLength(1);
  await page.goto('/report-lost');
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  expect((await page.locator('.pet-form').boundingBox())!.x).toBeCloseTo(title.x, 0);
});

test('photo search on a computer waits behind one button', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
  await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [{
    id: '5a70755d-d0fb-4123-a074-097719d4c350', name: 'Ердийн зарын жишээ', type: 'Нохой', status: 'lost', district: 'Баянзүрх',
    place: 'Туршилтын гудамж 101 тоот', created_at: '2026-11-07T00:00:00Z',
  }] }));
  await page.goto('/listings');
  const card = page.locator('.pet-card').first();
  await expect(card).toBeVisible();
  await expect(card).toContainText('Баянзүрх');
  await expect(card).not.toContainText('101');
  expect((await card.boundingBox())!.y).toBeLessThan(440);
  const button = page.getByRole('button', { name: 'Зургаар хайх' });
  const panel = page.locator('#match-upload-panel');
  await expect(panel).toBeHidden();
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toContainText('төхөөрөмж дээр');
  await button.click();
  await expect(panel).toBeHidden();
});

for (const path of ['/adoptions', '/sitting']) {
  test(`${path} leads somewhere useful while it is empty`, async ({ page }) => {
    await prepare(page);
    await page.route(/127\.0\.0\.1:54321\/rest\/v1\/(rpc\/)?\w*(adoption|sitting)\w*/, route => route.fulfill({ json: [] }));
    await page.goto(path);
    const links = page.locator('.empty-links').getByRole('link');
    await expect(links).toHaveText(['Алдсан, олдсон зар үзэх', 'Мал эмнэлэг хайх']);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await links.last().click();
    await expect(page).toHaveURL('/clinics');
  });
}

test('the page follows the device theme until the visitor picks one', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/privacy');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Бараан горим руу сэлгэх' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  // Going back to what the device uses means following it again.
  await page.getByRole('button', { name: 'Цайвар горим руу сэлгэх' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveAttribute('data-theme', 'dark');
});
