import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

const listing = {
  id: '9d4f2c10-5b7e-4a63-8f21-3c6d7e8f9a10', type: 'Нохой', name: 'Банди', breed: null, color: 'Хар, цээж цагаан', status: 'lost',
  district: 'Баянзүрх', place: 'Туршилтын талбай', phone: '99112233', phone_hidden: false, photo_url: null, photo_urls: [], lat: null, lng: null,
  reward: null, resolved: false, created_by: null, created_at: '2026-12-01T03:00:00Z',
};

async function prepare(page: Page, theme = 'light') {
  await page.addInitScript(value => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-theme', value);
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  }, theme);
}

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 700 }, { width: 1280, height: 720 }]) {
  test(`the question field stays under the talk at ${size.width}×${size.height}`, async ({ page }) => {
    await prepare(page);
    await page.setViewportSize(size);
    await page.goto('/assistant');
    const log = page.getByRole('log');
    const field = page.locator('#assistant-message');
    const send = page.getByRole('button', { name: 'Илгээх', exact: true });
    const fieldIsBelow = async () => {
      const [talk, box] = [await log.boundingBox(), await field.boundingBox()];
      expect(box!.y).toBeGreaterThanOrEqual(talk!.y + talk!.height - 1);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(send).toBeInViewport({ ratio: 1 });
    };
    await expect(field).toBeVisible();
    await fieldIsBelow();
    if (size.width > 700) {
      // The examples stay whole even when the notice takes one more line.
      await page.locator('.disclaimer').evaluate(element => { element.style.minHeight = '60px'; });
      expect(await log.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
      await fieldIsBelow();
    }

    await field.fill('Нохой хоол идэхгүй байвал яах вэ?');
    await field.press('Enter');
    const answer = log.locator('.message.assistant').nth(1);
    await expect(answer.locator('.message-text')).toBeVisible();
    // A long answer starts at its first line.
    await expect.poll(async () => (await answer.boundingBox())!.y - (await log.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    await fieldIsBelow();

    await page.getByText('Амьтны мэдээлэл', { exact: true }).click();
    await expect(page.getByLabel('Амьтны нас')).toBeVisible();
    // The browser reports the opened part a moment later, and the panel grows with it.
    await expect.poll(async () => {
      const [panel, hint] = [(await page.locator('.assistant-page').boundingBox())!, (await page.locator('.context-hint').boundingBox())!];
      return hint.y + hint.height - panel.y - panel.height;
    }).toBeLessThanOrEqual(0);
  });
}

test('contact is shown once on a wide pet page and reached by a jump on a phone', async ({ page }) => {
  await prepare(page);
  await page.route('http://127.0.0.1:54321/rest/v1/pets**', route => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({ json: (route.request().headers().accept ?? '').includes('vnd.pgrst.object') ? listing : [listing] });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/pets/${listing.id}`);
  const jump = page.locator('.detail-entry-actions .contact-shortcut');
  const contact = page.getByRole('region', { name: 'Холбоо барих' });
  const facts = page.getByRole('region', { name: 'Амьтны мэдээлэл' });
  await expect(contact.getByRole('button', { name: /Дугаар харах/ })).toBeInViewport({ ratio: 1 });
  await expect(jump).toBeHidden();
  expect((await contact.boundingBox())!.y).toBeLessThan((await facts.boundingBox())!.y);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(jump).toBeVisible();
  expect((await facts.boundingBox())!.y).toBeLessThan((await contact.boundingBox())!.y);
  await jump.click();
  await expect(contact).toBeInViewport();
});

test('maps follow the dark theme', async ({ page }) => {
  await prepare(page, 'dark');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/clinics');
  const map = page.locator('.clinic-map');
  await expect(map.locator('.leaflet-marker-icon').first()).toBeVisible();
  await page.locator('.clinic-card').first().getByRole('button', { name: 'Газрын зураг' }).click();
  await expect(map.locator('.leaflet-popup')).toBeVisible();
  expect(await map.locator('.leaflet-tile-pane').evaluate(element => getComputedStyle(element).filter)).toContain('invert');
  const lightest = (selector: string) => map.locator(selector).first().evaluate(element =>
    Math.max(...getComputedStyle(element).backgroundColor.match(/[\d.]+/g)!.slice(0, 3).map(Number)));
  for (const part of ['.leaflet-popup-content-wrapper', '.leaflet-bar a', '.leaflet-control-attribution']) expect(await lightest(part), part).toBeLessThan(90);
  // Only the tiles are turned over, never the pins.
  expect(await map.locator('.leaflet-marker-pane').evaluate(element => getComputedStyle(element).filter)).toBe('none');
});
