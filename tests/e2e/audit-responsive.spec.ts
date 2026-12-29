import { test, expect } from './fixtures';
import type { Locator } from '@playwright/test';
import sharp from 'sharp';
import { DEFAULT_PAGE_SIZE } from '../../lib/pagination';

async function expectFullSelectLabel(control: Locator) {
  await expect(control).toBeVisible();
  const screenshot = await control.screenshot({ animations: 'disabled' });
  const original = await control.evaluate(el => {
    const select = el as HTMLSelectElement;
    const previous = select.style.textOverflow;
    select.style.textOverflow = 'clip';
    return previous;
  });
  try {
    const withoutEllipsis = await control.screenshot({ animations: 'disabled' });
    const [visible, reference] = await Promise.all(
      [screenshot, withoutEllipsis].map(bytes => sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true })),
    );
    expect(visible.info.width).toBe(reference.info.width);
    expect(visible.info.height).toBe(reference.info.height);
    let changedPixels = 0;
    for (let offset = 0; offset < visible.data.length; offset += visible.info.channels) {
      if ([0, 1, 2].some(channel => Math.abs(visible.data[offset + channel] - reference.data[offset + channel]) > 20)) {
        changedPixels += 1;
      }
    }
    expect(changedPixels, 'The selected label should render without an ellipsis').toBeLessThanOrEqual(3);
  } finally {
    await control.evaluate((el, previous) => { (el as HTMLSelectElement).style.textOverflow = previous; }, original);
  }
}

for (const method of ['detail link', 'browser back'] as const) {
  test(`returns to a listing loaded by Show more via ${method}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    const district = 'Баянзүрх';
    const records = Array.from({ length: DEFAULT_PAGE_SIZE + 6 }, (_, index) => ({
      id: `5a70755d-d0fb-4123-a074-${String(index).padStart(12, '0')}`,
      name: `Туршилтын зар ${index + 1}`, status: 'lost', type: 'Нохой', district, resolved: false,
      place: '22 хороо', color: 'Хар', created_at: '2026-11-07T00:00:00Z',
    }));
    const target = records[DEFAULT_PAGE_SIZE + 2];
    const offsets: number[] = [];
    await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => {
      const params = new URL(route.request().url()).searchParams;
      const id = params.get('id');
      if (id) return route.fulfill({ json: records.find(record => id === `eq.${record.id}`) ?? null });
      const offset = Number(params.get('offset') ?? 0);
      offsets.push(offset);
      return route.fulfill({ json: records.slice(offset, offset + Number(params.get('limit') ?? DEFAULT_PAGE_SIZE + 1)) });
    });
    await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
    await page.goto(`/listings?district=${encodeURIComponent(district)}&status=lost`);
    const showMore = page.getByRole('button', { name: 'Илүү үзэх' });
    await showMore.click();
    const listing = page.locator('.pet-card').filter({ hasText: target.name });
    const detailLink = listing.locator('.listing-card-link');
    await detailLink.scrollIntoViewIfNeeded();
    const savedScroll = await page.evaluate(() => window.scrollY);
    expect(savedScroll).toBeGreaterThan(1000);
    await detailLink.click();
    await expect(page).toHaveURL(url => url.pathname === `/pets/${target.id}`);
    if (method === 'browser back') await page.goBack();
    else await page.getByRole('link', { name: 'Жагсаалт руу буцах', exact: true }).click();

    await expect(page).toHaveURL(url => url.pathname === '/listings' && url.searchParams.get('district') === district && url.searchParams.get('status') === 'lost');
    await expect(listing).toBeInViewport();
    await expect.poll(() => page.evaluate(y => Math.abs(window.scrollY - y), savedScroll)).toBeLessThanOrEqual(4);
    expect(offsets.slice(0, 2)).toEqual([0, DEFAULT_PAGE_SIZE]);
    if (method === 'detail link') expect(offsets).toEqual([0, DEFAULT_PAGE_SIZE, 0, DEFAULT_PAGE_SIZE]);

    await page.getByRole('button', { name: 'Шүүлтүүр (2)', exact: true }).click();
    const districtFilter = page.getByRole('combobox', { name: 'Дүүргээр шүүх' });
    await districtFilter.selectOption('Хан-Уул');
    await expect(showMore).toBeVisible();
    await districtFilter.selectOption(district);
    await expect(showMore).toBeVisible();
    await expect(listing).toHaveCount(0);
    expect(offsets.slice(-2)).toEqual([0, 0]);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(savedScroll);
  });
}

for (const { path, title } of [
  { path: '/settings', title: 'Тохиргоогоо харахын тулд нэвтэрнэ үү' },
  { path: '/notifications', title: 'Мэдэгдлээ харахын тулд нэвтэрнэ үү' },
  { path: '/activity', title: 'Хүсэлтүүдээ харахын тулд нэвтэрнэ үү' },
]) {
  test(`${path} exposes one main landmark to guests`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    await page.goto(path);
    const main = page.getByRole('main');
    await expect(main).toHaveCount(1);
    await expect(main).toHaveAttribute('id', 'main-content');
    await expect(main.getByRole('heading', { name: title })).toBeVisible();
  });
}

// Read-only public acceptance checks. Run against the locally updated app.
for(const width of [360,390,768,1366]) {
 test(`public page overflow and open report form at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.addInitScript(()=>{localStorage.setItem('mur-onboarding-v2-seen','1');localStorage.setItem('mur-install-dismissed','1');localStorage.setItem('mur-analytics-consent','declined');localStorage.setItem('mur-lang','mn');});
  for(const route of ['/','/report-lost','/report-found','/privacy','/clinics']) {
   await page.goto(route);
   await expect(page.locator('h1').first()).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(1);
   if(route.startsWith('/report-')) {
    await expect(page.getByText('Нэвтрэхгүйгээр бөглөж болно.')).toBeVisible();
    await expect(page.locator('input[type=file]')).toHaveCount(1);
   }
  }
 });
}

for (const { width, height } of [
  { width: 320, height: 568 }, { width: 360, height: 640 },
  { width: 375, height: 667 }, { width: 390, height: 844 },
]) {
  test(`the consent notice waits below the listings results at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      localStorage.setItem('mur-onboarding-v2-seen', '1');
      localStorage.setItem('mur-install-dismissed', '1');
      localStorage.setItem('mur-lang', 'mn');
    });
    await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [] }));
    await page.goto('/listings?status=found');

    const notice = page.locator('.analytics-notice');
    const emptyTitle = page.locator('.empty-title');
    const filters = page.locator('.filters-panel');
    const resultsStatus = page.locator('.results-status');
    await expect(page.locator('.filter-field--search .filter-label')).toHaveText('Зар хайх');
    await expect(page.getByRole('searchbox', { name: 'Зар хайх' })).toHaveAttribute('placeholder', 'Нэр, өнгө');
    await expect(emptyTitle).toBeVisible();
    await expect(resultsStatus).toHaveRole('status');
    await expect(resultsStatus).toHaveText('Хайлтад тохирох бичлэг олдсонгүй');
    await expect(notice).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    const [text, buttons, noticeBox, title, filtersBox] = await Promise.all([
      notice.locator('p').boundingBox(),
      notice.locator('.analytics-actions').boundingBox(),
      notice.boundingBox(),
      emptyTitle.boundingBox(),
      filters.boundingBox(),
    ]);
    expect(text!.width).toBeGreaterThan(noticeBox!.width - 28);
    expect(text!.y + text!.height).toBeLessThan(buttons!.y);
    expect(title!.y).toBeLessThan(filtersBox!.y + filtersBox!.height + 48);
    expect(title!.y + title!.height).toBeLessThan(noticeBox!.y);
    const type = page.getByRole('combobox', { name: 'Төрлөөр шүүх' });
    const district = page.getByRole('combobox', { name: 'Дүүргээр шүүх' });
    await page.evaluate(() => document.fonts.ready);
    const status = page.getByRole('combobox', { name: 'Төлвөөр шүүх' });
    // One filter comes from the link, so the closed button must say so.
    const filterToggle = page.getByRole('button', { name: 'Шүүлтүүр (1)', exact: true });
    await expect(filterToggle).toHaveAttribute('aria-expanded', 'false');
    for (const select of [status, type, district]) await expect(select).toBeHidden();
    await filterToggle.click();
    await expect(status).toHaveValue('found');
    const [statusBox, typeBox, districtBox] = await Promise.all([status.boundingBox(), type.boundingBox(), district.boundingBox()]);
    expect(typeBox!.y).toBeCloseTo(statusBox!.y, 0);
    expect(districtBox!.y).toBeGreaterThan(typeBox!.y + typeBox!.height);
    expect(districtBox!.width).toBeGreaterThan(typeBox!.width + statusBox!.width);
    if (width === 320) {
      await expectFullSelectLabel(type);
      await expectFullSelectLabel(district);
    }

    const photoSearch = page.getByRole('button', { name: 'Зургаар хайх' });
    const photoPanel = page.locator('#match-upload-panel');
    await expect(photoPanel).toBeHidden();
    await photoSearch.click();
    await expect(photoPanel).toBeVisible();
    await photoSearch.click();
    await expect(photoPanel).toBeHidden();

    const post = page.getByRole('button', { name: 'Зар оруулах', exact: true });
    await post.click();
    const reportMenu = page.locator('#nav-report');
    const reportLinks = reportMenu.getByRole('link');
    await expect(reportLinks).toHaveCount(3);
    for (const [index, name, href] of [
      [0, 'Амьтнаа алдсан', '/report-lost'],
      [1, 'Амьтан олсон', '/report-found'],
      [2, 'Амьтан харсан', '/listings?status=lost&seen=1'],
    ] as const) {
      const option = reportLinks.nth(index);
      await expect(option).toHaveText(name);
      await expect(option).toHaveAttribute('href', href);
      await expect(option).toBeVisible();
      const box = (await option.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await option.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    if (width === 375) {
      await post.focus();
      await page.keyboard.press('Tab');
      await expect(reportLinks.first()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(reportMenu).toBeHidden();
      await expect(post).toBeFocused();

      await page.keyboard.press('Enter');
      await expect(reportMenu).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(reportLinks.first()).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(reportLinks.nth(1)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(reportLinks.nth(2)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('.mobile-menu-btn')).toBeFocused();
      await expect(reportMenu).toBeHidden();
    } else {
      await post.click();
    }

    await notice.getByRole('button', { name: 'Татгалзах' }).click();
    const clear = page.getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' });
    await clear.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await expect(page).toHaveURL(/\/listings$/);
    await expect(emptyTitle).toHaveText('Одоогоор зар алга');
    await expect(resultsStatus).toHaveText('Одоогоор зар алга');
    await expect(page.locator('.empty-actions a')).toHaveCount(2);
    for (const action of await page.locator('.empty-actions a').all()) await expect(action).toBeVisible();
    const saveSearch = page.getByRole('button', { name: 'Хайлтыг хадгалах', exact: true });
    const login = page.getByRole('dialog', { name: 'Нэвтрэх' });
    if (width === 320) {
      await saveSearch.click();
      const hint = page.locator('.toast-stack').getByText('Эхлээд нэгээс доошгүй шүүлтүүр сонгоно уу.', { exact: true });
      await expect(hint).toBeVisible();
      await expect(login).toHaveCount(0);
      await hint.click();
    }
    await district.selectOption('Сонгинохайрхан');
    await expect(district).toHaveValue('Сонгинохайрхан');
    await expectFullSelectLabel(district);

    await saveSearch.click();
    await expect(login).toContainText('Хайлтаа хадгалахын тулд нэвтэрнэ үү.');
    expect(new URL(page.url()).searchParams.get('district')).toBe('Сонгинохайрхан');
  });
}

test('listings reach the results with photo search collapsed on a short landscape screen', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.addInitScript(() => {
    localStorage.setItem('mur-onboarding-v2-seen', '1');
    localStorage.setItem('mur-install-dismissed', '1');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-lang', 'mn');
  });
  await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [] }));
  await page.goto('/listings');

  const photoSearch = page.getByRole('button', { name: 'Зургаар хайх' });
  const photoPanel = page.locator('#match-upload-panel');
  await expect(photoSearch).toHaveAttribute('aria-expanded', 'false');
  await expect(photoPanel).toBeHidden();
  // On a low screen the button stays on the line of the search instead of taking a line of its own.
  expect(Math.abs((await photoSearch.boundingBox())!.y - (await page.locator('.filter-toggle').boundingBox())!.y)).toBeLessThan(2);
  await expect(page.locator('.empty-title')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await photoSearch.click();
  await expect(photoSearch).toHaveAttribute('aria-expanded', 'true');
  await expect(photoPanel).toBeVisible();
  await photoSearch.click();
  await expect(photoPanel).toBeHidden();
});

test('photo search uses WASM without a GPU adapter and retries a failed model load', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => null } });
  });
  const api = 'http://127.0.0.1:54321/rest/v1';
  await page.route(api + '/pets?**', route => route.fulfill({ json: [] }));
  await page.route(api + '/rpc/match_pet_cover_ids', route => route.fulfill({ json: [] }));
  await page.route(api + '/rpc/match_pets_hybrid', route => route.fulfill({ json: [] }));
  await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2', route => route.fulfill({
    contentType: 'application/javascript',
    headers: { 'access-control-allow-origin': '*' },
    body: `
      export const env = {};
      let attempts = 0;
      export async function pipeline(task, model, {device}) {
        const root = document.documentElement;
        root.dataset.attempts = (root.dataset.attempts || '') + device + ',';
        if (++attempts === 1) throw new Error('temporary model failure');
        return async () => ({ data: new Float32Array(384).fill(1) });
      }
    `,
  }));
  await page.goto('/listings');
  const file = {
    name: 'test.png', mimeType: 'image/png',
    buffer: await sharp({ create: { width: 4, height: 4, channels: 3, background: 'white' } }).png().toBuffer(),
  };
  const input = page.locator('#match-file');
  await input.setInputFiles(file);
  await expect(page.locator('.match-status')).toContainText('Зургаар хайхад алдаа гарлаа.');
  await input.setInputFiles(file);
  await expect(page.locator('.match-status')).toContainText('Төстэй зар олдсонгүй.');
  await expect(page.locator('html')).toHaveAttribute('data-attempts', 'wasm,wasm,');
});

test('a failed photo search stays visible when the upload panel is collapsed', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
  await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [{
    id: '5a70755d-d0fb-4123-a074-097719d4c350',
    name: 'Ердийн зарын жишээ', type: 'Нохой', status: 'lost', district: 'Баянзүрх',
    created_at: '2026-11-07T00:00:00Z',
  }] }));
  await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
  await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2**', route => route.abort());
  await page.goto('/listings');
  const ordinaryListing = page.getByText('Ердийн зарын жишээ');
  await expect(ordinaryListing).toBeVisible();

  const toggle = page.getByRole('button', { name: 'Зургаар хайх' });
  const photoPanel = page.locator('#match-upload-panel');
  const fileName = `${'long-name-'.repeat(8)}dog.png`;
  await toggle.click();
  await photoPanel.locator('input[type="file"]').setInputFiles({
    name: fileName, mimeType: 'image/png', buffer: Buffer.from('invalid image'),
  });
  await toggle.click();
  await expect(photoPanel).toBeHidden();
  await expect(page.getByText(fileName)).toBeVisible();
  const status = page.locator('.results-status');
  await expect(status).toBeVisible();
  await expect(status).toContainText('Зургаар хайхад алдаа гарлаа.');
  await expect(status).toContainText('Зарын ердийн жагсаалтыг харуулж байна.');
  await expect(ordinaryListing).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await page.getByRole('button', { name: 'Зургийн хайлтыг цэвэрлэх' }).click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.getByText(fileName)).toHaveCount(0);
  await expect(ordinaryListing).toBeVisible();
});

test('clinic appointment requests explain telephone confirmation before sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
  await page.goto('/clinics');

  // A phone card keeps the request and the map behind «Дэлгэрэнгүй».
  await page.locator('.clinic-more').first().click();
  const request = page.getByRole('button', { name: 'Цаг хүсэх', exact: true }).first();
  const confirmation = 'МӨР хүсэлтийг бүртгэнэ. Эмнэлэг рүү залгаж өдөр, цагаа баталгаажуулна уу.';
  // The page says it once above the list; every request button points to it.
  await expect(page.locator('#clinic-call-first')).toBeVisible();
  await expect(request).toHaveAccessibleDescription(/Хүссэн цагаа ч утсаар баталгаажуулна/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  await request.click();
  const login = page.getByRole('dialog', { name: 'Нэвтрэх' });
  await expect(login.getByText(confirmation, { exact: false })).toBeVisible();
  await expect(login).toContainText('Цаг хүсэхийн тулд нэвтэрнэ үү.');
});

for (const { width, height } of [
  { width: 320, height: 568 }, { width: 390, height: 844 },
  { width: 430, height: 932 }, { width: 768, height: 1024 },
]) {
  test(`clinic selection opens a fully visible map popup at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    await page.goto('/clinics');
    if (width <= 700) await page.locator('.clinic-more').first().click();
    const trigger = page.getByRole('button', { name: /^Газрын зураг: / }).first();
    const name = await trigger.locator('xpath=ancestor::article').getByRole('heading').innerText();
    const clinic = page.getByRole('article', { name, exact: true });
    const address = await clinic.locator('.clinic-facts dd').first().innerText();
    await trigger.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Эмнэлгийн байршил' });
    const map = dialog.locator('.clinic-map');
    const popup = map.locator('.leaflet-popup');
    const dismiss = popup.getByRole('button', { name: 'Мэдээллийн цонх хаах', exact: true });
    await expect(map).toBeInViewport();
    await expect.poll(() => map.locator('.leaflet-tile-loaded').count()).toBeGreaterThan(0);
    await expect(map.locator('.leaflet-control-attribution a[href="https://www.openstreetmap.org/copyright"]')).toBeVisible();
    const marker = map.locator('img.leaflet-marker-icon').first();
    const clinicMarker = map.getByAltText(name, { exact: true });
    await expect(marker).toHaveAttribute('src', '/map-marker.svg');
    await expect.poll(() => marker.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await expect(popup.getByText(name, { exact: true })).toBeVisible();
    await expect(popup.getByText(address, { exact: true })).toBeVisible();
    await expect.poll(() => popup.evaluate(element => {
      const map = element.closest('.clinic-map')!.getBoundingClientRect();
      const popup = element.getBoundingClientRect();
      const content = element.querySelector('.leaflet-popup-content')!;
      return popup.left >= map.left - 1 && popup.right <= map.right + 1 && content.scrollWidth <= content.clientWidth + 1;
    })).toBe(true);
    const zoom = map.locator('.leaflet-bottom.leaflet-right .leaflet-control-zoom');
    await expect(zoom).toBeVisible();
    await expect.poll(() => popup.evaluate(element => {
      const controls = element.closest('.clinic-map')!.querySelector('.leaflet-control-zoom')!;
      return element.getBoundingClientRect().bottom <= controls.getBoundingClientRect().top;
    })).toBe(true);
    await expect(zoom.getByRole('button', { name: 'Томруулах', exact: true })).toBeVisible();
    await expect(zoom.getByRole('button', { name: 'Жижигрүүлэх', exact: true })).toBeVisible();
    await expect(dismiss).toBeVisible();
    if (width === 390) {
      // Keep the map open while the language setting changes in another tab.
      await page.evaluate(() => {
        localStorage.setItem('mur-lang', 'en');
        window.dispatchEvent(new StorageEvent('storage', { key: 'mur-lang', oldValue: 'mn', newValue: 'en' }));
      });
      const englishMap = page.getByRole('dialog', { name: 'Clinic locations' }).locator('.clinic-map');
      await expect(englishMap.locator('.leaflet-popup')).toHaveCount(1);
      for (const label of ['Zoom in', 'Zoom out', 'Close popup']) {
        await expect(englishMap.getByRole('button', { name: label, exact: true })).toBeVisible();
      }
      await page.evaluate(() => {
        localStorage.setItem('mur-lang', 'mn');
        window.dispatchEvent(new StorageEvent('storage', { key: 'mur-lang', oldValue: 'en', newValue: 'mn' }));
      });
      await expect(popup).toHaveCount(1);
    }
    if (width === 390) await dismiss.press('Enter');
    else await dismiss.click();
    await expect(popup).toHaveCount(0);
    await expect(clinicMarker).toBeFocused();
    if (width === 390) {
      await page.keyboard.press('Enter');
      await expect(popup.getByText(name, { exact: true })).toBeVisible();
      await expect(dismiss).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(popup).toHaveCount(0);
      await expect(clinicMarker).toBeFocused();

      const otherName = await map.locator('img.leaflet-marker-icon').evaluateAll((markers, name) =>
        markers.map(marker => marker.getAttribute('alt')).find(alt => alt && alt !== name), name);
      expect(otherName).toBeTruthy();
      const otherMarker = map.getByAltText(otherName!, { exact: true });
      await otherMarker.press('Enter');
      await expect(popup).toHaveCount(1);
      await expect(popup.getByText(otherName!, { exact: true })).toBeVisible();
      await expect(dismiss).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(otherMarker).toBeFocused();
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(clinic.getByRole('button', { name: width === 390 ? /^Газрын зураг: / : 'Сонгосон эмнэлэг' })).toBeFocused();
  });
}

for (const { width, height } of [
  { width: 568, height: 320 }, { width: 640, height: 360 }, { width: 844, height: 390 },
]) {
  test(`clinic search and map controls fit the first landscape viewport at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    await page.goto('/clinics');

    const search = page.getByRole('searchbox', { name: 'Нэр эсвэл хаягаар хайх' });
    const map = page.getByRole('button', { name: 'Газрын зураг', exact: true });
    await expect(search).toBeInViewport({ ratio: 1 });
    await expect(map).toBeInViewport({ ratio: 1 });
    for (const control of [search, map]) {
      await expect.poll(() => control.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const bottomNav = document.querySelector('.bottom-nav');
        const visibleBottom = bottomNav?.getClientRects().length
          ? bottomNav.getBoundingClientRect().top : window.innerHeight;
        return bounds.bottom <= visibleBottom
          && element.contains(document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2));
      })).toBe(true);
    }
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

    await map.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Эмнэлгийн байршил' });
    await expect(dialog.locator('.clinic-map')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(map).toBeFocused();
  });
}

test('clinic filters follow visual keyboard order and return focus to search after clearing', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
  await page.goto('/clinics');

  const search = page.getByRole('searchbox', { name: 'Нэр эсвэл хаягаар хайх' });
  const filters = page.getByRole('region', { name: 'Тохирох эмнэлэг олох' });
  const map = filters.getByRole('button', { name: 'Газрын зураг', exact: true });
  const clear = page.locator('.results-heading').getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' });
  const more = filters.getByRole('button', { name: 'Шүүлтүүр', exact: true });
  await more.click();
  await search.fill('тохирохгүй эмнэлэг');
  await expect(clear).toBeVisible();
  expect((await clear.boundingBox())!.y).toBeGreaterThan((await map.boundingBox())!.y);
  await search.press('Shift+Tab');
  await expect(clear).not.toBeFocused();
  await search.focus();
  for (const control of [
    more,
    filters.getByRole('combobox', { name: 'Хот, дүүрэг, аймаг' }),
    filters.getByRole('combobox', { name: 'Үйлчилгээ' }),
    filters.getByRole('button', { name: 'Нээлттэй' }),
    filters.getByRole('button', { name: 'Надад ойр' }),
    map,
    clear,
  ]) {
    await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
  }
  await page.keyboard.press('Shift+Tab');
  await expect(map).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(clear).toHaveCount(0);
  await expect(page.locator('.clinic-card').first()).toBeVisible();

  await search.fill('тохирохгүй эмнэлэг');
  const emptyClear = page.locator('.empty-state').getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' });
  await emptyClear.focus();
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
});

for (const { width, height } of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`assistant keeps the question and health notice above the fold at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    await page.goto('/assistant');

    const panel = page.getByRole('tabpanel', { name: 'AI зөвлөх' });
    const question = panel.getByRole('textbox', { name: 'Асуулт', exact: true });
    const send = panel.getByRole('button', { name: 'Илгээх', exact: true });
    const notice = panel.getByText('AI зөвлөгөө малын эмчийг орлохгүй.', { exact: true });
    const log = panel.getByRole('log');
    for (const item of [question, send, notice]) {
      await expect(item).toBeInViewport({ ratio: 1 });
      await expect.poll(() => item.evaluate(element => {
        const bottomNav = document.querySelector('.bottom-nav');
        const bottom = bottomNav && bottomNav.getClientRects().length
          ? bottomNav.getBoundingClientRect().top : window.innerHeight;
        return element.getBoundingClientRect().bottom <= bottom;
      })).toBe(true);
    }
    await expect(question).toHaveAccessibleDescription(/AI зөвлөгөө малын эмчийг орлохгүй/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => log.evaluate(element => element.clientHeight)).toBeGreaterThanOrEqual(160);

    const disclosure = panel.getByText('Амьтны мэдээлэл', { exact: true });
    const type = panel.getByLabel('Амьтны төрөл');
    const age = panel.getByLabel('Амьтны нас');
    await expect(type).toBeHidden();
    await expect(age).toBeHidden();
    await disclosure.focus();
    await page.keyboard.press('Enter');
    await type.selectOption('Нохой');
    await age.fill('3');
    await disclosure.click();
    await expect(type).toBeHidden();
    await disclosure.click();
    await expect(type).toHaveValue('Нохой');
    await expect(age).toHaveValue('3');
    await disclosure.click();

    const text = 'Нохой хоол идэхгүй байвал яах вэ?';
    await question.fill(text);
    if (width === 320) {
      const assistantTab = page.getByRole('tab', { name: 'AI зөвлөх' });
      const messagesTab = page.getByRole('tab', { name: 'Зурвас', exact: true });
      await assistantTab.focus();
      await page.keyboard.press('ArrowLeft');
      await expect(messagesTab).toBeFocused();
      await expect(messagesTab).toHaveAttribute('aria-selected', 'true');
      await expect(question).toBeHidden();
      await expect(page).toHaveURL(/\/messages$/);
      await page.keyboard.press('ArrowRight');
      await expect(assistantTab).toBeFocused();
      await expect(page).toHaveURL(/\/messages\?tab=assistant$/);
      await expect(question).toHaveValue(text);
      await disclosure.click();
      await expect(type).toHaveValue('Нохой');
      await expect(age).toHaveValue('3');
      await disclosure.click();
    }
    await expect(send).toBeEnabled();
    await question.press('Enter');
    await expect(log.getByText(text, { exact: true })).toBeVisible();
    await expect(log.locator('.message.assistant')).toHaveCount(2);
    await expect(notice).toBeVisible();
  });
}

test.describe('messages server rendering', () => {
  test.use({ javaScriptEnabled: false });

  test('the assistant link renders the assistant tab before hydration', async ({ page }) => {
    await page.goto('/assistant');

    await expect(page).toHaveURL(/\/messages\?tab=assistant$/);
    await expect(page.locator('#assistant-tab')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#messages-tab')).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator('#assistant-message')).toBeVisible();
    await expect(page.locator('#messages-panel')).toHaveCount(0);
  });
});

for (const { path, table, empty } of [
  { path: '/adoptions', table: 'adoptions', empty: 'Одоогоор үрчлүүлэх амьтан алга' },
  { path: '/sitting', table: 'sitting_listings', empty: 'Одоогоор асрах зар алга' },
]) {
  test(`${path} shows a compact search status and restores focus when filters are cleared`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    // One listing on arrival; it is gone by the time the filters are used.
    let rows: object[] = [];
    await page.route(`http://127.0.0.1:54321/rest/v1/${table}?**`, route => route.fulfill({ json: rows }));
    await page.goto(path);
    // With nothing posted there is nothing to filter, and the page still says why it is empty.
    await expect(page.locator('.empty-title')).toHaveText(empty);
    await expect(page.locator('.filters-panel')).toHaveCount(0);
    rows = [{
      id: '5a70755d-d0fb-4123-a074-097719d4c351', name: 'Жишээ', type: 'Нохой', pet_type: 'Нохой', district: 'Налайх',
      place: 'Жишээ', description: 'Жишээ', phone: '', price: null, created_at: '2026-11-07T00:00:00Z',
    }];
    await page.reload();

    const status = page.locator('.results-heading [role="status"]');
    const district = page.getByLabel('Дүүргээр шүүх');
    const type = page.getByLabel('Төрлөөр шүүх');
    await expect(status).toHaveText('1 зар олдлоо');
    rows = [];
    await page.getByRole('button', { name: 'Шүүлтүүр', exact: true }).click();
    await district.selectOption('Сонгинохайрхан');
    await page.getByRole('button', { name: 'Шүүлтүүр (1)', exact: true }).click();
    await expect(status).toHaveText('Хайлтад тохирох бичлэг олдсонгүй');
    await expect(status).toBeInViewport({ ratio: 1 });
    await expect.poll(() => status.evaluate(element => element.getBoundingClientRect().bottom)).toBeLessThan(510);
    await expect(type).toBeHidden();
    await page.getByRole('button', { name: 'Шүүлтүүр (1)', exact: true }).click();
    await type.selectOption('Нохой');
    await page.getByRole('button', { name: 'Шүүлтүүр (2)', exact: true }).click();
    await expect(type).toBeHidden();

    const clear = page.locator('.results-heading').getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' });
    await clear.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await expect(district).toHaveValue('');
    await expect(type).toHaveValue('');
    await expect(status).toHaveText(empty);

    await page.getByRole('button', { name: 'Шүүлтүүр', exact: true }).click();
    await district.selectOption('Сонгинохайрхан');
    const emptyClear = page.locator('.empty-state').getByRole('button', { name: 'Шүүлтүүр цэвэрлэх' });
    await emptyClear.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await expect(status).toHaveText(empty);
  });
}

for (const { path, heading, description } of [
  { path: '/saved', heading: 'Хадгалснаа харахын тулд нэвтэрнэ үү', description: 'Хадгалсан зар, хайлт зөвхөн танд харагдана.' },
  { path: '/my-pets', heading: 'Амьтдаа харахын тулд нэвтэрнэ үү', description: 'Эрүүл мэндийн бүртгэл, вакцины сануулга зөвхөн танд харагдана.' },
]) {
  test(`${path} explains its sign-in purpose`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    await page.goto(path);
    const gate = page.locator('.state-panel').filter({ has: page.getByRole('heading', { name: heading, exact: true }) });
    await expect(gate).toContainText(description);

    await gate.getByRole('button', { name: 'Нэвтрэх', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Нэвтрэх' })).toContainText(heading);
  });
}
