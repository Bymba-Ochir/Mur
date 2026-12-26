import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
});

/** Selects whose arrow is missing or whose text could run under it. */
const badSelects = (page: Page) => page.locator('select').evaluateAll(nodes => nodes.filter(node => {
  const style = getComputedStyle(node);
  return !style.backgroundImage.includes('svg') || parseFloat(style.paddingInlineEnd) < 22;
}).map(node => node.id));

async function openBreed(page: Page) {
  await page.goto('/report-lost');
  await page.locator('.species-option').first().click();
  await page.getByText('Нэр, үүлдэр (заавал биш)').click();
  const trigger = page.locator('#pet-breed');
  await trigger.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  return trigger;
}

test('every select shows the same arrow with room for it', async ({ page }) => {
  for (const [path, first] of [['/clinics', '#clinic-district'], ['/listings', '#listing-status'], ['/assistant', '#assistant-pet-type'], ['/report-lost', '']]) {
    await page.goto(path);
    if (first) await expect(page.locator(first)).toBeAttached();
    expect(await badSelects(page), path).toEqual([]);
  }
});

test('a select opens a styled list and works from the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones keep their own picker');
  await page.goto('/clinics');
  const select = page.locator('#clinic-service');
  await expect(page.locator('.clinic-card').first()).toBeVisible();
  test.skip(!await page.evaluate(() => CSS.supports('appearance', 'base-select') && matchMedia('(hover: hover) and (pointer: fine)').matches), 'This browser keeps its own list');
  await select.focus();
  await page.keyboard.press('Space');
  const option = select.locator('option').nth(1);
  await expect(option).toBeVisible();
  // It opens below the field when there is room, so the label stays readable.
  expect((await option.boundingBox())!.y).toBeGreaterThan((await select.boundingBox())!.y);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(select).toHaveValue((await option.getAttribute('value'))!);
  await expect(option).toBeHidden();
  await expect(select).toBeFocused();
});

test('Escape closes an open list without closing the window around it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones keep their own picker');
  await page.goto('/');
  await page.getByRole('button', { name: 'Санал хүсэлт' }).first().click();
  const select = page.locator('#feedback-category');
  await select.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await expect(select).toBeVisible();
  await expect(select).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(select).toHaveCount(0);
});

test('the breed list works from the keyboard and gives focus back', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no arrow keys');
  const trigger = await openBreed(page);
  await expect(page.getByRole('textbox', { name: 'Үүлдэр хайх...' })).toBeFocused();
  await page.keyboard.type('банхар');
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(trigger).toContainText('Монгол банхар');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option').nth(1)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('the breed list on a phone stays on the screen and leaves the keyboard closed', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout');
  await openBreed(page);
  await expect(page.locator('.breed-popover')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('textbox', { name: 'Үүлдэр хайх...' })).not.toBeFocused();
});
