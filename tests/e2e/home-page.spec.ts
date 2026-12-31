import { test, expect } from './fixtures';

const scenarios = [
  { width: 1440, lang: 'mn', theme: 'light', motion: 'no-preference' },
  { width: 1041, lang: 'en', theme: 'dark', motion: 'reduce' },
  { width: 768, lang: 'en', theme: 'dark', motion: 'reduce' },
  { width: 390, lang: 'mn', theme: 'light', motion: 'reduce' },
  { width: 320, lang: 'en', theme: 'dark', motion: 'no-preference' },
] as const;

test.beforeEach(async ({ baseURL }) => {
  const target = new URL(baseURL ?? 'http://localhost:3000');
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname)) {
    throw new Error('Home acceptance tests require the local app');
  }
});

for (const scenario of scenarios) {
  test(`home keeps public actions and clear instructions at ${scenario.width}px in ${scenario.lang}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width: scenario.width, height: 900 });
    await page.emulateMedia({ reducedMotion: scenario.motion });
    await page.addInitScript(({ lang, theme }) => {
      localStorage.setItem('mur-lang', lang);
      localStorage.setItem('mur-theme', theme);
      localStorage.setItem('mur-analytics-consent', 'declined');
    }, scenario);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', scenario.lang);
    await expect(page.locator('html')).toHaveAttribute('data-theme', scenario.theme);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.hero-actions a')).toHaveCount(3);
    await expect(page.locator('.hero-actions a').last()).toHaveAttribute('href', '/listings?status=lost&seen=1');
    for (const action of await page.locator('.hero-actions a').all()) {
      await expect(action).toBeInViewport();
      // The entrance transform can round 44 CSS pixels to 43.99997 in Chromium.
      expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.01);
    }

    const guide = page.getByRole('button', { name: scenario.lang === 'mn' ? 'Заавар үзэх' : 'View guide', exact: true });
    await expect(guide).toBeInViewport();
    await expect(guide).toHaveAttribute('aria-haspopup', 'dialog');
    expect((await guide.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.01);
    if (scenario.width <= 480) {
      expect((await guide.boundingBox())!.y).toBeLessThan((await page.locator('.hero-preview').boundingBox())!.y);
    }

    if (scenario.width >= 600 && scenario.width <= 860) {
      // A tablet has no empty half: the listing stands beside the actions and reaches the page edge.
      const [actions, preview, faq] = await Promise.all(['.hero-actions', '.hero-preview', '.home-faq'].map(async selector => (await page.locator(selector).boundingBox())!));
      expect(Math.abs(preview.y - actions.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(preview.x + preview.width - faq.x - faq.width)).toBeLessThanOrEqual(1);
    }

    await expect(page.locator('.home a[href="/my-pets"]')).toHaveCount(0);
    const mobileMenu = page.locator('.mobile-menu-btn');
    const services = page.locator('.services-trigger');
    if (scenario.width > 1040) {
      await expect(mobileMenu).toBeHidden();
      await services.click();
      await expect(services).toHaveAttribute('aria-expanded', 'true');
      const links = page.locator('#nav-services a');
      for (const [index, href] of ['/adoptions', '/sitting', '/clinics'].entries()) {
        await expect(links.nth(index)).toHaveAttribute('href', href);
        await expect(links.nth(index)).toBeVisible();
      }
      await expect(links).toHaveCount(3);
      await expect(page.locator('.mobile-backdrop')).toHaveCount(0);
      await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');
      await page.keyboard.press('Tab');
      await expect(links.first()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(services).toHaveAttribute('aria-expanded', 'false');
      await expect(services).toBeFocused();
    } else {
      await expect(services).toBeHidden();
      await mobileMenu.click();
      await expect(page.locator('.mobile-nav a[href="/my-pets"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('.mobile-dropdown')).toHaveCount(0);
      await expect(mobileMenu).toBeFocused();
    }

    const questions = page.locator('.home-faq summary');
    // Each question is its own card, like the services below, with no line under it.
    const looks = await page.locator('.home-faq details, .service-card').evaluateAll(items => items.map(item => {
      const style = getComputedStyle(item);
      return [style.borderTopWidth, style.borderBottomWidth, style.borderRadius, style.backgroundColor].join(' ');
    }));
    expect(new Set(looks).size).toBe(1);
    await expect(questions).toHaveCount(3);
    await questions.first().click();
    await expect(page.locator('.home-faq details').first().locator('a')).toBeVisible();
    await questions.first().click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test('every public home action opens an existing destination', async ({ page, request }) => {
  await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: [] }));
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  await page.goto('/');
  const destinations = [...new Set(await page.locator('.home a').evaluateAll(nodes => nodes.map(node => node.getAttribute('href'))))].sort();
  expect(destinations).toEqual(['/report-lost', '/report-found', '/listings', '/listings?status=lost&seen=1', '/adoptions', '/sitting', '/clinics', '/assistant'].sort());
  for (const destination of destinations) {
    const response = await request.get(destination!);
    expect(response.ok(), `${destination} must be available`).toBe(true);
  }
});

test('"I saw a pet" opens the lost listings and says what to do next', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  await page.goto('/');
  await page.locator('.hero-actions').getByRole('link', { name: /^Амьтан харсан/ }).click();
  await expect(page).toHaveURL('/listings?status=lost&seen=1');
  await expect(page.locator('.seen-hint')).toContainText('«Би харсан»');
  await expect(page.getByRole('combobox', { name: 'Төлвөөр шүүх', includeHidden: true })).toHaveValue('lost');
  await page.goto('/listings');
  await expect(page.locator('.filters-panel')).toBeVisible();
  await expect(page.locator('.seen-hint')).toHaveCount(0);
});

test('"I saw this" on a listing card opens the report form in one step', async ({ page }, testInfo) => {
  const id = '00000000-0000-4000-8000-000000000001';
  const pet = {
    id, status: 'lost', name: 'Бамбар', type: 'Нохой', breed: '', color: 'шаргал', place: 'Туршилтын талбай', district: 'Баянзүрх',
    phone: '', phone_hidden: true, has_reward: true, reward: null, photo_url: null, color_signature: null, lat: null, lng: null,
    resolved: false, created_by: '00000000-0000-4000-8000-000000000002', created_at: '2026-12-20T00:00:00Z', is_hidden: false, archived_at: null,
  };
  await page.route('**/rest/v1/pets?*', route => route.fulfill({
    json: route.request().headers().accept.includes('object') ? pet : [pet],
  }));
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  await page.goto('/listings?status=lost&seen=1');
  const card = page.locator('.pet-card').filter({ hasText: 'Бамбар' });
  await expect(card).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('card.png') });
  await card.getByRole('link', { name: 'Би харсан: Бамбар' }).click();
  await expect(page).toHaveURL(new RegExp(`/pets/${id}\\?returnTo=.*#sighting-form$`));
  const form = page.locator('#sighting-form');
  await expect(form).toBeFocused();
  await expect(form).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('form.png') });
  // A reward is visible beside the status, and a shared link does not reopen the sender's form.
  await expect(page.locator('.detail-heading .detail-reward')).toHaveText('Шагналтай');
  await page.locator('.detail-entry-actions').getByRole('button', { name: 'Хуваалцах' }).click();
  await expect(page.getByRole('dialog').locator('.fb')).toHaveAttribute('href', new RegExp(encodeURIComponent(`/pets/${id}`) + '$'));
  await page.screenshot({ path: testInfo.outputPath('share.png') });
  await page.keyboard.press('Escape');
  await page.goBack();
  await expect(card).toHaveCount(1);
});

for (const width of [1280, 375]) {
  test(`the newest listing replaces the example without moving the page at ${width}px`, async ({ page }) => {
    const id = '00000000-0000-4000-8000-000000000001';
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    let requested = '';
    await page.route('**/rest/v1/pets?*', async route => {
      requested = route.request().url();
      await held;
      await route.fulfill({ json: [{
        id, status: 'lost', name: 'Туршилтын маш урт нэртэй нохой Бамбар', type: 'Нохой',
        color: 'шаргал, цээж цагаан, улаан хүзүүвчтэй, баруун чих нь унжсан', district: 'Сонгинохайрхан', created_at: '2026-12-20T00:00:00Z',
      }] });
    });
    await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
    await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const preview = page.locator('.hero-preview');
    await expect(preview).toHaveAttribute('aria-busy', 'true');
    await expect(page.getByText('Жишээ зар', { exact: true })).toHaveCount(0);
    await expect.poll(() => requested).not.toBe('');
    const before = (await preview.boundingBox())!.height;
    release();
    await expect(preview.getByText('Сүүлийн зар', { exact: true })).toBeVisible();
    await expect(preview.locator('.preview-title a')).toHaveAttribute('href', `/pets/${id}`);
    const grown = (await preview.boundingBox())!.height - before;
    expect(Math.abs(grown)).toBeLessThanOrEqual(2);
    // The public home page must not ask for contact details or the exact place.
    const columns = new URL(requested).searchParams.get('select')!.split(',');
    for (const hidden of ['*', 'phone', 'place', 'lat', 'lng', 'created_by']) expect(columns).not.toContain(hidden);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test('the footer leads to who runs Mur, and the card opens the feedback form', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  await page.goto('/privacy');
  await page.locator('footer a[href="/#about"]').click();
  const card = page.locator('#about');
  await expect(card).toBeInViewport();
  await expect(card.getByRole('heading', { level: 3 })).toHaveText('Бямба-Очир');
  const write = card.getByRole('button', { name: 'Санал хүсэлт', exact: true });
  expect((await write.boundingBox())!.height).toBeGreaterThanOrEqual(44 - 0.01);
  await write.click();
  await expect(page.getByRole('dialog').locator('#feedback-message')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(write).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});
