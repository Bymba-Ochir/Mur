import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

async function openAt(page: Page, time: string) {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
  await page.clock.setFixedTime(new Date(time + ':00+08:00'));
  await page.goto('/clinics');
}

// The clinic is in Mongolia even when the phone is set to another country's time.
test.use({ timezoneId: 'America/New_York' });

test('the clinic directory shows and filters what is open now in Mongolia', async ({ page }) => {
  await openAt(page, '2026-12-21T12:00'); // Monday noon
  const cards = page.locator('.clinic-card');
  const count = page.locator('.results-heading p');
  await expect(cards.first().locator('.opening.open')).toHaveText(/^Одоо нээлттэй · \d\d:\d\d хүртэл$/);
  const all = parseInt(await count.innerText(), 10);
  const toggle = page.getByRole('button', { name: 'Одоо нээлттэй', exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(parseInt(await count.innerText(), 10)).toBeLessThan(all);
  while (await page.getByRole('button', { name: 'Илүү үзэх' }).count()) await page.getByRole('button', { name: 'Илүү үзэх' }).click();
  await expect(page.locator('.opening.open')).toHaveCount(await cards.count());
  await page.getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' }).click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(count).toHaveText(new RegExp('^' + all));
});

test('at night the directory says when clinics open again instead of showing an empty page', async ({ page }) => {
  await openAt(page, '2026-12-21T23:00');
  await expect(page.locator('.opening.open')).toHaveCount(0);
  await expect(page.locator('.opening.closed').first()).toHaveText(/^Хаалттай · маргааш \d\d:\d\d цагт нээнэ$/);
  await page.getByRole('button', { name: 'Одоо нээлттэй', exact: true }).click();
  await expect(page.getByText('Хуваариар яг одоо нээлттэй эмнэлэг алга.')).toBeVisible();
  await page.getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' }).last().click();
  await expect(page.locator('.clinic-card').first()).toBeVisible();
});

test('someone who saw a pet gets there from the header, even while browsing listings', async ({ page, isMobile }) => {
  await openAt(page, '2026-12-21T12:00');
  await page.goto('/listings');
  await expect(page.locator('.seen-hint')).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'Зар оруулах', exact: true }).click();
  await page.locator(isMobile ? '#nav-report' : '.nav-links').getByRole('link', { name: 'Амьтан харсан' }).click();
  await expect(page.locator('.seen-hint')).toBeVisible();
  await expect(page.locator('#listing-status')).toHaveValue('lost');
});
