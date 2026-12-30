import { expect, test, type Page } from '@playwright/test';

const id = '00000000-0000-4000-8000-000000000001';
const row = {
  id, status: 'lost', name: 'Бамбар', type: 'Нохой', breed: '', age: '', gender: 'Эр', description: 'Жишээ зар', place: '',
  color: 'шаргал, цээж цагаан, улаан хүзүүвчтэй, баруун чих нь унжсан, сүүл нь үсэрхэг', district: 'Баянзүрх', created_at: '2026-12-20T00:00:00Z',
};
const prepare = (page: Page) => page.addInitScript(() => {
  localStorage.setItem('mur-analytics-consent', 'declined');
  localStorage.setItem('mur-onboarded', '1');
});
const withPet = async (page: Page, change = {}) => {
  await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: [{ ...row, ...change }] }));
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
};

for (const width of [1280, 320]) {
  test(`the newest listing says what it is and what to do at ${width}px`, async ({ page }) => {
    await prepare(page);
    await withPet(page);
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const card = page.locator('.hero-preview');
    await expect(card.locator('.preview-status')).toHaveText('Алдсан · Нохой');
    await expect(card.getByRole('link', { name: 'Би харсан: Бамбар' })).toHaveAttribute('href', `/pets/${id}#sighting-form`);
    await expect(card.getByRole('link', { name: 'Дэлгэрэнгүй үзэх: Бамбар' }).last()).toHaveAttribute('href', `/pets/${id}`);
    for (const link of await card.locator('.preview-actions a').all()) expect((await link.boundingBox())!.height).toBeCloseTo(44, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test('a found animal on the home page does not ask for sightings', async ({ page }) => {
  await prepare(page);
  await withPet(page, { status: 'found' });
  await page.goto('/');
  await expect(page.locator('.preview-status')).toHaveText('Олдсон · Нохой');
  await expect(page.locator('.preview-actions a')).toHaveCount(1);
});

for (const [width, height] of [[1280, 620], [1024, 768], [390, 664], [320, 568]]) {
  test(`first-visit notices cover nothing at ${width}x${height}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('mur-onboarding-v2-seen', '1'));
    await withPet(page);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const consent = page.locator('.analytics-notice');
    await expect(consent).toBeVisible();
    const footer = (await page.locator('footer').first().boundingBox())!;
    const main = (await page.locator('#main-content').boundingBox())!;
    const box = (await consent.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(main.y + main.height);
    expect(box.y + box.height).toBeLessThanOrEqual(footer.y);
    if (width > 640) {
      await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
      const install = page.locator('.install-banner');
      await expect(install).toBeVisible();
      expect((await install.boundingBox())!.y).toBeGreaterThanOrEqual(main.y + main.height);
      await expect(install).toHaveCSS('position', 'static');
    }
    await consent.getByRole('button', { name: 'Татгалзах' }).click();
    await expect(consent).toHaveCount(0);
  });
}

test('every card names its kind the same way', async ({ page }) => {
  await prepare(page);
  await withPet(page);
  for (const table of ['adoptions', 'sitting_listings']) await page.route(`**/rest/v1/${table}?*`, route => route.fulfill({ json: [{ ...row, pet_type: 'Нохой', price: 0, phone: '', phone_hidden: true }] }));
  await page.route('**/rest/v1/adoption_photos?*', route => route.fulfill({ json: [] }));
  const looks: string[] = [];
  for (const [path, label] of [['/listings', 'Алдсан'], ['/adoptions', 'Үрчлүүлэх'], ['/sitting', 'Асрах']]) {
    await page.goto(path);
    // The server's own rows show first, so wait for the example.
    await expect(page.locator('.listing-card-link').first()).toHaveText(/Бамбар|Жишээ зар/, { timeout: 15_000 });
    const badge = page.locator('.thumb .badge').first();
    await expect(badge).toHaveText(label);
    looks.push(await badge.evaluate(element => {
      const style = getComputedStyle(element);
      return [style.color, style.backgroundColor, style.fontFamily, style.fontSize, style.fontWeight, style.borderRadius, style.textTransform].join(' | ');
    }));
    // Same photo shape, label place and no shade over the photo.
    expect(await page.locator('.thumb').first().evaluate(element => {
      const frame = element.getBoundingClientRect(), label = element.querySelector('.badge')!.getBoundingClientRect();
      return [Math.round(frame.height / frame.width * 100), Math.round(label.left - frame.left), Math.round(frame.bottom - label.bottom), getComputedStyle(element, '::after').backgroundImage];
    }), path).toEqual([75, 12, 12, 'none']);
  }
  expect(new Set(looks).size, looks.join('\n')).toBe(1);
});

for (const width of [1440, 1280, 1024, 920]) {
  test(`a listing leaves no empty space under its photo at ${width}px`, async ({ page }) => {
    await prepare(page);
    await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: route.request().headers().accept?.includes('object') ? row : [row] }));
    await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/pets/${id}`);
    await expect(page.locator('.detail-status')).toHaveText('Алдсан');
    await expect(page.locator('.contact-block')).toBeVisible();
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    await expect(async () => {
      const [photo, title, contact, facts] = [await box('.media-frame'), await box('.detail-heading'), await box('.contact-block'), await box('.detail-info')];
      expect(photo.x + photo.width).toBeLessThan(title.x);
      expect(Math.abs(photo.y + photo.height - contact.y - contact.height)).toBeLessThanOrEqual(1);
      expect(facts.y - photo.y - photo.height).toBeLessThanOrEqual(24);
      expect(facts.x).toBeCloseTo(photo.x, 0);
    }).toPass({ timeout: 5000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test('messages and suggestions have different icons', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const paths = await page.locator('header').evaluate(header => ['a[href="/messages"]', 'button[aria-haspopup="dialog"]']
    .map(selector => header.querySelector(`:is(${selector}) svg`)?.innerHTML));
  expect(paths.every(Boolean)).toBe(true);
  expect(paths[0]).not.toBe(paths[1]);
});

const accountPages = ['/messages', '/notifications', '/activity', '/my-pets', '/saved', '/settings', '/profile', '/profile/edit', '/adoptions/new', '/sitting/new'];

test('account pages ask a visitor to sign in before the scripts arrive', async ({ page }) => {
  await prepare(page);
  await page.route('**/_next/static/**/*.js*', route => route.abort());
  for (const path of accountPages) {
    await page.goto(path);
    await expect(page.locator('#main-content .state-panel__actions button').first(), path).toBeVisible();
    await expect(page.locator('#main-content [aria-busy="true"]:visible'), path).toHaveCount(0);
  }
});

test('a signed-in person never sees the sign-in message while the page loads', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => localStorage.setItem('sb-127-auth-token', '{}'));
  await page.route('**/_next/static/**/*.js*', route => route.abort());
  for (const path of accountPages) {
    await page.goto(path);
    await expect(page.locator('#main-content [aria-busy="true"], #main-content [aria-live]').first(), path).toBeVisible();
    await expect(page.locator('#main-content .state-panel__actions'), path).toBeHidden();
  }
});

test('the example questions fit on the smallest phone', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/messages?tab=assistant');
  const conversation = page.locator('.conversation');
  const last = page.locator('.suggestions button:visible').last();
  await expect(last).toHaveText('Амьтны өдөр тутмын арчилгааг тайлбарлаач.');
  const [box, shown] = [(await conversation.boundingBox())!, (await last.boundingBox())!];
  expect(shown.y + shown.height).toBeLessThanOrEqual(box.y + box.height + 1);
  expect(shown.height).toBeGreaterThanOrEqual(44 - 0.01);
});

for (const [path, table] of [['/adoptions', 'adoptions'], ['/sitting', 'sitting_listings']]) {
  test(`${path} without listings shows the latest lost and found animals`, async ({ page }) => {
    await prepare(page);
    await withPet(page);
    await page.route(`**/rest/v1/${table}?*`, route => route.fulfill({ json: [] }));
    await page.goto(path);
    const recent = page.getByRole('region', { name: 'Сүүлийн алдсан, олдсон зар' });
    await expect(recent.getByRole('heading', { name: /Бамбар/ })).toBeVisible();
    await expect(recent).toHaveAttribute('aria-busy', 'false');
    // One listing leaves room for the next step, so the row reaches the end of the page.
    if (page.viewportSize()!.width > 900) {
      const invite = (await recent.getByRole('complementary').boundingBox())!;
      const row = (await recent.boundingBox())!;
      expect(Math.abs(invite.x + invite.width - row.x - row.width)).toBeLessThanOrEqual(1);
      await expect(recent.getByRole('link', { name: 'Амьтнаа алдсан', exact: true })).toBeVisible();
    }
    // Posting here is the point of the page, so nothing below competes with that button.
    const solid = page.locator("#main-content .btn-base[data-variant='primary']:visible");
    await expect(solid).toHaveCount(1);
    await expect(solid).toHaveAttribute('href', `${path}/new`);
  });
}
