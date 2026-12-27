import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

async function prepare(page: Page, theme = 'light') {
  await page.addInitScript(value => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-theme', value);
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  }, theme);
}

/** Contrast of a colour against what is painted behind the element. */
function contrasts(page: Page, selector: string, property: 'color' | 'borderTopColor', pseudo?: string) {
  return page.locator(selector).evaluateAll((elements, { property, pseudo }) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const paint = (colours: string[]) => {
      canvas.clearRect(0, 0, 1, 1);
      for (const colour of colours) { canvas.fillStyle = colour; canvas.fillRect(0, 0, 1, 1); }
      return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map(value => (value /= 255) <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return elements.filter(element => (element as HTMLElement).offsetWidth).map(element => {
      const behind: string[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) behind.unshift(getComputedStyle(node).backgroundColor);
      const [high, low] = [light(paint(behind)), light(paint([...behind, getComputedStyle(element, pseudo)[property]]))].sort((a, b) => b - a);
      return (high + 0.05) / (low + 0.05);
    });
  }, { property, pseudo });
}

for (const theme of ['light', 'dark']) {
  test(`example text in fields and the next form steps can be seen (${theme})`, async ({ page }) => {
    await prepare(page, theme);
    for (const path of ['/listings', '/clinics', '/assistant', '/report-lost']) {
      await page.goto(path);
      const fields = 'input[placeholder], textarea[placeholder]';
      await expect(page.locator(fields).filter({ visible: true }).first()).toBeVisible();
      const values = await contrasts(page, fields, 'color', '::placeholder');
      expect(values.length).toBeGreaterThan(0);
      for (const value of values) expect(value, path).toBeGreaterThanOrEqual(4.5);
    }
    const steps = await contrasts(page, '.paw:not(.active):not(.done)', 'borderTopColor');
    expect(steps).toHaveLength(2);
    for (const value of steps) expect(value).toBeGreaterThanOrEqual(3);
  });
}

for (const { path, table, title } of [
  { path: '/adoptions', table: 'adoptions', title: 'Үрчлүүлэх гурван алхам' },
  { path: '/sitting', table: 'sitting_listings', title: 'Асрах гурван алхам' },
]) {
  test(`${path} explains itself while nothing is posted`, async ({ page }) => {
    await prepare(page);
    await page.route(`http://127.0.0.1:54321/rest/v1/${table}?**`, route => route.fulfill({ json: [] }));
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const steps = page.getByRole('region', { name: title });
      await expect(steps.getByRole('listitem')).toHaveCount(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const tops = await steps.getByRole('listitem').evaluateAll(items => new Set(items.map(item => Math.round(item.getBoundingClientRect().top))).size);
      expect(tops).toBe(width < 760 ? 3 : 1);
    }
  });
}

test('clinic pins never cover each other and a group opens into its clinics', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/clinics');
  const map = page.locator('.clinic-map');
  await expect(map.locator('.leaflet-marker-icon').first()).toBeVisible();
  const covered = () => map.locator('.leaflet-marker-icon').evaluateAll(pins => {
    const boxes = pins.map(pin => pin.getBoundingClientRect());
    return boxes.flatMap((a, index) => boxes.slice(index + 1).filter(b =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length;
  });
  const clinicsShown = () => map.locator('.leaflet-marker-icon').evaluateAll(pins =>
    pins.reduce((sum, pin) => sum + (pin.classList.contains('map-group') ? Number(pin.textContent) : 1), 0));
  const total = await clinicsShown();
  expect(await covered()).toBe(0);

  const group = map.getByRole('button', { name: /^\d+ эмнэлэг, томруулж харах$/ }).first();
  await expect(group).toBeVisible();
  const pinsBefore = await map.locator('.leaflet-marker-icon').count();
  await group.press('Enter');
  await expect.poll(() => map.locator('.leaflet-marker-icon').count()).toBeGreaterThan(pinsBefore);
  // The keyboard continues from the place that was opened, not from the top of the page.
  await expect(map.locator('.leaflet-marker-icon:focus')).toHaveCount(1);
  expect(await covered()).toBe(0);
  expect(await clinicsShown()).toBe(total);

  // A clinic chosen from the list always has its own pin.
  const card = page.locator('.clinic-card').first();
  const name = await card.getByRole('heading').innerText();
  await card.getByRole('button', { name: 'Газрын зураг' }).click();
  await expect(map.getByAltText(name, { exact: true })).toBeVisible();
  await expect(map.locator('.leaflet-popup')).toContainText(name);
  expect(await covered()).toBe(0);
  await map.getByRole('button', { name: 'Жижигрүүлэх', exact: true }).click();
  await expect(map.locator('.leaflet-popup')).toContainText(name);
});
