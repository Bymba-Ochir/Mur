import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

const listing = {
  id: '9d4f2c10-5b7e-4a63-8f21-3c6d7e8f9a10', type: 'Нохой', name: 'Банди', breed: null, color: 'Хар, цээж цагаан', status: 'lost',
  district: 'Баянзүрх', place: 'Туршилтын талбай', phone: '99112233', phone_hidden: false, photo_url: null, photo_urls: [], lat: null, lng: null,
  reward: null, resolved: false, created_by: '11111111-1111-4111-8111-111111111111', created_at: '2026-12-01T03:00:00Z',
};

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
  // One number and one button to the rest: more than two clinics fit on the screen.
  for (const hidden of ['.clinic-actions .btn-base', '.phone-list a:nth-child(2)']) await expect(card.locator(hidden).first()).toBeHidden();
  expect((await card.boundingBox())!.height).toBeLessThan(180);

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
  for (const shown of await card.locator('.clinic-actions .btn-base').all()) await expect(shown).toBeVisible();
  // Every number and button keeps a full line of text and its half of the row.
  for (const control of await card.locator('.phone-list a, .clinic-actions button, .clinic-actions > a').all()) {
    const box = (await control.boundingBox())!;
    expect(box.height).toBeLessThan(50);
    expect(box.width).toBeGreaterThan(140);
  }
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await less.click();
  await expect(card.locator('.services')).toBeHidden();
});

test('a phone says shortly when the opening hours are not known', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/clinics');
  await expect(page.locator('.opening:not(.unknown)').first()).toBeVisible();
  const more = page.getByRole('button', { name: 'Илүү үзэх' });
  while (await more.count()) await more.click();
  const unknown = page.locator('.clinic-card').filter({ has: page.locator('.opening.unknown') });
  expect(await unknown.count()).toBeGreaterThan(0);
  for (const card of await unknown.all()) {
    await expect(card.locator('.opening')).toHaveText(/^(Ажиллах цаг тодорхойгүй|Дуудлагаар)$/);
    expect((await card.locator('.opening').boundingBox())!.height).toBeLessThan(24);
    await expect(card.locator('.clinic-facts dt', { hasText: 'Ажиллах цаг' })).toHaveCount(0);
  }
});

test('a computer keeps the address and hours and opens the rest in place', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/clinics');
  const card = page.locator('.clinic-card').first();
  for (const fact of await card.locator('.clinic-facts > div').all()) await expect(fact).toBeVisible();
  for (const hidden of ['.services', '.clinic-source']) await expect(card.locator(hidden)).toBeHidden();
  expect((await card.boundingBox())!.height).toBeLessThan(340);
  await page.evaluate(() => Promise.all(document.getAnimations().map(item => item.finished.catch(() => null))));
  const more = card.locator('.clinic-more');
  const before = (await more.boundingBox())!.y;
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(card.locator('.services')).toBeVisible();
  expect((await more.boundingBox())!.y).toBeCloseTo(before, 0);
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
  await card.locator('.clinic-more').click();
  for (const button of await card.locator('.clinic-actions .btn-base').all()) expect((await button.boundingBox())!.height).toBeLessThan(50);
  const background = (selector: string) => card.locator(selector).first().evaluate(element => getComputedStyle(element).backgroundColor);
  expect(await background('.phone-list a')).toBe('rgb(238, 235, 255)');
  expect(await background('.clinic-actions .btn-base:nth-child(2)')).toBe('rgba(0, 0, 0, 0)');
  expect(await background('.clinic-more')).toBe('rgba(0, 0, 0, 0)');
});

test('public pages open with one title and the report form lines up with it', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ['/listings', '/adoptions', '/adoptions/new', '/sitting', '/sitting/new', '/clinics', '/messages', '/privacy']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('.page-header .eyebrow')).toHaveCount(0);
  }
  await page.goto('/report-lost');
  const title = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
  expect((await page.locator('.pet-form').boundingBox())!.x).toBeCloseTo(title.x, 0);
});

for (const lang of ['mn', 'en']) {
  test(`small phones keep search text and buttons on one line (${lang})`, async ({ page }) => {
    await prepare(page);
    await page.addInitScript(value => localStorage.setItem('mur-lang', value), lang);
    await page.route('http://127.0.0.1:54321/rest/v1/adoptions?**', route => route.fulfill({ json: [{
      id: '5a70755d-d0fb-4123-a074-097719d4c351', name: 'Жишээ', type: 'Муур', color: 'бор', district: 'Баянзүрх', place: '22 хороо',
      phone: '', phone_hidden: true, created_at: '2026-11-07T00:00:00Z',
    }] }));
    const cut = () => page.getByRole('searchbox').evaluate((field: HTMLInputElement) => {
      const { font, paddingLeft, paddingRight, borderLeftWidth, borderRightWidth } = getComputedStyle(field);
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = font;
      // A search field's clientWidth already leaves its padding out, so start from the whole box.
      const room = field.getBoundingClientRect().width - [paddingLeft, paddingRight, borderLeftWidth, borderRightWidth].reduce((sum, side) => sum + parseFloat(side), 0);
      return pen.measureText(field.placeholder).width - room;
    });
    const lines = (selector: string) => page.locator(selector).evaluateAll(items => items.map(item => {
      const range = document.createRange();
      range.selectNodeContents(item);
      return new Set([...range.getClientRects()].filter(box => box.width > 14 && box.height > 8).map(box => Math.round(box.bottom / 9))).size;
    }));
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/listings');
      await expect(page.locator('.photo-toggle')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await cut()).toBeLessThanOrEqual(0);
      expect(await lines('h1')).toEqual([1]);
      // Fonts are drawn a few pixels wider on some systems, so the title needs room to spare.
      expect(await page.locator('h1').evaluate(title => {
        const range = document.createRange();
        range.selectNodeContents(title);
        return title.clientWidth - range.getBoundingClientRect().width;
      })).toBeGreaterThan(8);
      // The search and the filter button share the first line; the photo search waits below them.
      const [field, toggle, photo] = await Promise.all(['.search-control', '.filter-toggle', '.photo-toggle'].map(item => page.locator(item).boundingBox()));
      expect(toggle!.y).toBeCloseTo(field!.y, 0);
      expect(toggle!.x).toBeGreaterThan(field!.x + field!.width);
      expect(photo!.y).toBeGreaterThanOrEqual(field!.y + field!.height);
      expect([field, toggle, photo].map(box => Math.round(box!.height))).toEqual([44, 44, 44]);
      expect(await overflow(page)).toBeLessThanOrEqual(1);
      await page.goto('/adoptions');
      await expect(page.locator('.pet-card').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await cut()).toBeLessThanOrEqual(0);
      await page.goto('/clinics');
      await expect(page.locator('.clinic-card').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await cut()).toBeLessThanOrEqual(0);
      expect(await lines('.filter-buttons .btn-base')).toEqual([1, 1, 1]);
      // The chosen place and service are read in full once the finer choices are open.
      await page.locator('.clinic-directory .filter-toggle').click();
      await expect(page.locator('#clinic-service')).toBeVisible();
      expect(await cut()).toBeLessThanOrEqual(0);
      for (const spare of await page.locator('.filter-fields select').evaluateAll(items => items.map(item => {
        const select = item as HTMLSelectElement, style = getComputedStyle(select), pen = document.createElement('canvas').getContext('2d')!;
        pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - pen.measureText(select.selectedOptions[0].text).width;
      }))) expect(spare).toBeGreaterThan(4);
      expect(await page.locator('.filter-buttons .btn-base').evaluateAll(items => items.every(item => item.scrollWidth <= item.clientWidth + 1))).toBe(true);
      expect(await overflow(page)).toBeLessThanOrEqual(1);
    }
  });
}

test('photo search on a computer waits behind one button', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
  await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [{
    id: '5a70755d-d0fb-4123-a074-097719d4c350', name: 'Ердийн зарын жишээ', type: 'Нохой', status: 'lost', district: 'Баянзүрх',
    place: 'Туршилтын гудамж 101 тоот', created_at: '2026-11-07T00:00:00Z',
  }] }));
  await page.goto('/listings');
  // The server's own rows show first, so wait for the example.
  const card = page.locator('.pet-card').filter({ hasText: 'Ердийн зарын жишээ' });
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

test('the report form shows what stays public while the place holds a home number', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/report-lost');
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill('Шаргал');
  await page.getByRole('button', { name: 'Дараах', exact: true }).click();
  const place = page.locator('#pet-place');
  const notice = page.getByRole('status').getByText(/тоотын дугаарыг нууна/);
  await place.fill('3-р хороо, дэлгүүр');
  await expect(notice).toHaveCount(0);
  await place.fill('Туршилтын гудамж 101 тоот');
  await expect(notice).toHaveText('Байр, хашаа, тоотын дугаарыг нууна. Зар дээр ингэж харагдана: Туршилтын гудамж');
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  // Nothing public is left, so the form asks for a khoroo or landmark.
  await page.locator('#pet-district').selectOption('Хан-Уул');
  await place.fill('7-р байр');
  await expect(notice).toContainText('Хороо эсвэл ойролцоох газраа нэмж бичнэ үү.');
  await page.getByRole('button', { name: 'Дараах', exact: true }).click();
  await expect(page.locator('#pet-place-error')).toBeVisible();
  await place.fill('Туршилтын гудамж');
  await expect(notice).toHaveCount(0);
});

test('search fields look the same on the clinic and listing pages', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const looks = new Set<string>();
  for (const [path, label, input] of [['/clinics', '.filter-field--search .filter-label', '#clinic-search'], ['/listings', '.filter-field--search .filter-label', '.filter-field--search input']]) {
    await page.goto(path);
    const read = (selector: string) => page.locator(selector).first().evaluate(element => {
      const { color, fontSize, fontWeight } = getComputedStyle(element);
      return [color, fontSize, fontWeight];
    });
    looks.add([...await read(label), (await read(input))[2]].join('|'));
  }
  expect([...looks]).toHaveLength(1);
});

test('the main button has one colour across dark pages', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => localStorage.setItem('mur-theme', 'dark'));
  await page.goto('/');
  const colour = (selector: string) => page.locator(selector).first().evaluate(element => getComputedStyle(element).backgroundColor);
  const home = await colour('.hero-actions [data-variant="primary"]');
  await page.goto('/report-lost');
  expect(await colour('.pet-form [data-variant="primary"]')).toBe(home);
});

test('the assistant shows whole example questions and lines up with other pages', async ({ page, isMobile }) => {
  await prepare(page);
  await page.goto('/assistant');
  const log = page.getByRole('log');
  const last = log.getByRole('button', { name: 'Амьтны өдөр тутмын арчилгааг тайлбарлаач.' });
  await expect(last).toBeVisible();
  expect(await log.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.locator('#assistant-input-hint')).toBeVisible({ visible: !isMobile });
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test('every page that needs an account offers the same sign-in panel', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const looks = new Set<string>();
  for (const path of ['/profile', '/profile/edit', '/saved', '/notifications', '/my-pets', '/settings', '/activity', '/messages']) {
    await page.goto(path);
    const panel = page.getByRole('main').locator('.state-panel');
    const login = panel.getByRole('button', { name: 'Нэвтрэх', exact: true });
    await expect(login, path).toBeVisible();
    await expect(page.getByRole('main').getByRole('heading', { level: 1 }), path).toHaveCount(1);
    looks.add(await panel.locator('h1, h2').evaluate(element => { const { fontSize, fontWeight } = getComputedStyle(element); return [fontSize, fontWeight].join('|'); }));
    expect(await overflow(page), path).toBeLessThanOrEqual(1);
    if (path === '/profile') {
      await login.click();
      await expect(page.getByRole('dialog', { name: 'Нэвтрэх' })).toContainText('Танилцуулгаа харахын тулд нэвтэрнэ үү');
    }
  }
  expect([...looks]).toHaveLength(1);
});

test('the adviser has one name on the home page and in messages', async ({ page }) => {
  await prepare(page);
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('link', { name: /AI зөвлөх/ })).toBeVisible();
  await expect(page.getByText('AI туслах')).toHaveCount(0);
  await page.goto('/messages');
  await expect(page.getByRole('tab', { name: 'AI зөвлөх' })).toBeVisible();
  await page.goto('/messages?tab=assistant');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AI зөвлөх');
});

test('phone pages share one heading size, one margin and one button corner', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const sizes = new Set<string>(), corners = new Set<string>();
  for (const path of ['/listings', '/report-lost', '/clinics', '/adoptions', '/sitting', '/messages', '/messages?tab=assistant', '/my-pets', '/privacy']) {
    await page.goto(path);
    const heading = page.getByRole('main').getByRole('heading', { level: 1 });
    await expect(heading, path).toBeVisible();
    sizes.add(await heading.evaluate(element => { const { fontSize, fontWeight } = getComputedStyle(element); return `${fontSize} ${fontWeight}`; }));
    for (const corner of await page.locator('main :is(.btn-base, .card-sighting, .phone, select, .search-control, input.field):visible').evaluateAll(items => items.map(item => getComputedStyle(item).borderRadius))) corners.add(corner);
    expect(await overflow(page), path).toBeLessThanOrEqual(1);
  }
  expect([...sizes]).toHaveLength(1);
  expect([...corners]).toEqual(['10px']);

  const text = (await page.locator('.legal-body p').first().boundingBox())!, card = (await page.locator('.legal-body').boundingBox())!;
  expect(card.x).toBeCloseTo(16, 0);
  expect(text.x - card.x).toBeGreaterThanOrEqual(16);
  // The heading carries its own number; nothing repeats it.
  expect(await page.locator('.legal-body > section').first().innerText()).toMatch(/^1\. \S/);
  expect(await page.locator('.toc a').first().evaluate(link => getComputedStyle(link, '::before').content)).toBe('none');
  await expect(page.locator('.mobile-toc ol')).toHaveCSS('list-style-type', 'none');
  expect(card.x + card.width - text.x - text.width).toBeGreaterThanOrEqual(16);
});

test('the filters of the four lists look and sit the same', async ({ page }) => {
  await prepare(page);
  for (const table of ['adoptions', 'sitting_listings', 'pets']) {
    await page.route(`http://127.0.0.1:54321/rest/v1/${table}?**`, route => route.fulfill({ json: [{
      id: '5a70755d-d0fb-4123-a074-097719d4c351', name: 'Жишээ', type: 'Нохой', pet_type: 'Нохой', status: 'lost', district: 'Налайх',
      place: 'Жишээ', description: 'Жишээ', phone: '', price: null, created_at: '2026-11-07T00:00:00Z',
    }] }));
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const looks = new Set<string>();
    for (const path of ['/listings', '/adoptions', '/sitting', '/clinics']) {
      await page.goto(path);
      await expect(page.locator('.filters-panel'), path).toBeVisible();
      looks.add(await page.locator('.filters-panel').evaluate(panel => {
        const style = (item: Element, names: string[]) => names.map(name => getComputedStyle(item).getPropertyValue(name)).join(' ');
        const shown = [...panel.querySelectorAll<HTMLElement>('.search-control, select, .btn-base')].filter(item => item.checkVisibility());
        // On a computer everything is one row; on a phone the first row is the search and its button.
        const rows = new Set(shown.map(item => Math.round(item.getBoundingClientRect().bottom)));
        return JSON.stringify({
          panel: style(panel, ['padding', 'border-radius', 'background-color']),
          controls: [...new Set(shown.map(item => `${Math.round(item.getBoundingClientRect().height)} ${getComputedStyle(item).borderRadius}`))],
          fields: [...new Set(shown.filter(item => !item.matches('.btn-base')).map(item => style(item, ['border-color', 'background-color'])))],
          oneRow: innerWidth > 1000 ? rows.size : undefined,
        });
      }));
    }
    expect([...looks], String(width)).toHaveLength(1);
    if (width === 1280) expect(JSON.parse([...looks][0]).oneRow).toBe(1);
  }
});

test('the footer marks the page the visitor is on', async ({ page }) => {
  await prepare(page);
  const marked = page.locator('footer a[aria-current="page"]');
  await page.goto('/listings?status=lost&seen=1');
  await expect(marked).toHaveText('Амьтан харсан');
  await page.goto('/listings');
  await expect(marked).toHaveText('Бүх зар');
});

test('on a phone the clinic choices and the pet actions each stay on one line inside the page', async ({ page }) => {
  await prepare(page);
  await page.route('http://127.0.0.1:54321/rest/v1/pets**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: (route.request().headers().accept ?? '').includes('vnd.pgrst.object') ? listing : [listing] }) : route.continue());
  for (const [path, box, buttons] of [
    ['/clinics', '.filters-panel', '.filter-buttons .btn-base'],
    [`/pets/${listing.id}`, '.detail-entry-actions', '.detail-entry-actions > .btn-base, .detail-entry-actions > .contact-shortcut'],
  ]) for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(path);
    await expect(page.locator(buttons)).toHaveCount(3);
    const edge = (await page.locator(box).boundingBox())!;
    const boxes = await page.locator(buttons).evaluateAll(all => all.map(item => { const r = item.getBoundingClientRect(); return { top: r.top, right: r.right, cut: item.scrollWidth > item.clientWidth + 1 }; }));
    expect(new Set(boxes.map(item => Math.round(item.top))).size, `${path} ${width}`).toBe(1);
    expect(Math.max(...boxes.map(item => item.right)), `${path} ${width}`).toBeLessThanOrEqual(edge.x + edge.width + 1);
    expect(boxes.some(item => item.cut), `${path} ${width}`).toBe(false);
  }
});

test('the pet actions and the ways to reach the owner get lighter one by one', async ({ page }) => {
  await prepare(page);
  await page.route('http://127.0.0.1:54321/rest/v1/pets**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: (route.request().headers().accept ?? '').includes('vnd.pgrst.object') ? listing : [listing] }) : route.continue());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/pets/${listing.id}`);
  const fill = (selector: string) => page.locator(selector).evaluate(element => getComputedStyle(element).backgroundColor);
  const [solid, soft, none] = ['rgb(74, 61, 224)', 'rgb(238, 235, 255)', 'rgba(0, 0, 0, 0)'];
  await expect(page.locator('.detail-entry-actions > .btn-base')).toHaveCount(2);
  expect(await fill('.detail-entry-actions > .btn-base[data-variant="primary"]')).toBe(solid);
  expect(await fill('.detail-entry-actions > .contact-shortcut')).toBe(soft);
  expect(await fill('.detail-entry-actions > .btn-base[data-variant="secondary"]')).toBe(none);
  expect(await fill('#listing-contact .phone-action')).toBe(soft);
  expect(await fill('#listing-contact .chat-btn')).toBe(none);
});

test('every page title starts at the same height and section titles share one weight', async ({ page }) => {
  await prepare(page);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const tops = new Map<string, number>();
    for (const path of ['/listings', '/adoptions', '/sitting', '/clinics', '/report-lost', '/report-found', '/messages']) {
      await page.goto(path);
      const title = page.locator('main h1').first();
      await expect(title, path).toBeVisible();
      await page.locator('.page-transition').evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
      tops.set(path, Math.round((await title.boundingBox())!.y));
    }
    expect(new Set(tops.values()).size, JSON.stringify([...tops])).toBe(1);
  }
  await page.goto('/');
  const weights = await page.locator('main h2').evaluateAll(all => all.map(item => getComputedStyle(item).fontWeight));
  expect(new Set(weights)).toEqual(new Set(['700']));
});

test('the clinic map fills the height beside the list', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/clinics');
  const panel = page.locator('.map-panel');
  await expect(panel.locator('.leaflet-control-zoom-in')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(async () => { const box = (await panel.boundingBox())!; return Math.round(800 - box.y - box.height); }).toBeLessThanOrEqual(24);
  const map = (await page.locator('.clinic-map').boundingBox())!;
  expect(map.height).toBeGreaterThan(560);
});

test('a clinic choice is a tick that can be taken off again', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 47.918, longitude: 106.917 });
  await prepare(page);
  await page.goto('/clinics');
  const near = page.getByRole('button', { name: 'Надад ойр' });
  await expect(near).toHaveAttribute('aria-pressed', 'false');
  await near.click();
  await expect(near).toHaveAttribute('aria-pressed', 'true');
  await near.click();
  await expect(near).toHaveAttribute('aria-pressed', 'false');
});

test('the ways to reach the owner line up and the map buttons are easy to press', async ({ page }) => {
  await prepare(page);
  const placed = { ...listing, lat: 47.92, lng: 106.95 };
  await page.route('http://127.0.0.1:54321/rest/v1/pets**', route => route.request().method() === 'GET'
    ? route.fulfill({ json: (route.request().headers().accept ?? '').includes('vnd.pgrst.object') ? placed : [placed] }) : route.continue());
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/pets/${listing.id}`);
    const icons = page.locator('#listing-contact').locator('.chat-btn svg, .favorite-button svg, .owner-link svg');
    await expect(icons).toHaveCount(3);
    const lefts = await icons.evaluateAll(all => all.map(item => { const r = item.getBoundingClientRect(); return r.left + r.width / 2; }));
    expect(Math.max(...lefts) - Math.min(...lefts), String(width)).toBeLessThanOrEqual(1.5);
    await page.locator('.map-section').scrollIntoViewIfNeeded();
    const zoom = page.locator('.map-section .leaflet-bar a');
    await expect(zoom).toHaveCount(2);
    for (const box of await zoom.evaluateAll(all => all.map(item => item.getBoundingClientRect().toJSON()))) {
      expect(Math.min(box.width, box.height), String(width)).toBeGreaterThanOrEqual(44);
    }
  }
});

test('the report preview stands right beside the form and ends level with the page', async ({ page }) => {
  await prepare(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/report-lost');
  const card = page.locator('.preview-col .pet-card');
  await expect(card).toBeVisible();
  const [form, preview, shell] = await Promise.all([page.locator('.pet-form'), card, page.locator('.form-layout')].map(async item => (await item.boundingBox())!));
  expect(preview.x - form.x - form.width).toBeLessThanOrEqual(40);
  expect(Math.abs(preview.x + preview.width - shell.x - shell.width)).toBeLessThanOrEqual(1);
});

test('saving a search says what it is for and stays on one line on a phone', async ({ page }) => {
  await prepare(page);
  await page.goto('/listings?status=lost');
  const box = page.locator('.filter-actions');
  await expect(box).toContainText('Хайлтаа хадгалбал тохирох шинэ зар гарахад мэдэгдэнэ.');
  // Letters are a little wider on some devices, so the second round spaces them out.
  for (const wide of [false, true]) for (const width of [320, 360, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await box.evaluate((element, on) => element.querySelectorAll<HTMLElement>('*').forEach(item => { item.style.letterSpacing = on ? '.04em' : ''; }), wide);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), String(width)).toBe(0);
    const [save, saved] = await Promise.all([box.locator('.btn-base'), box.locator('.saved-link')].map(async item => (await item.boundingBox())!));
    expect(Math.abs(save.y + save.height / 2 - saved.y - saved.height / 2), String(width)).toBeLessThanOrEqual(1);
    expect(saved.x - save.x - save.width, String(width)).toBeGreaterThanOrEqual(8);
    expect(save.height, `${width} the button keeps one line`).toBeLessThanOrEqual(46);
  }
});

test('a search can be saved only once there is one', async ({ page }) => {
  await prepare(page);
  await page.goto('/listings');
  const box = page.locator('.filter-actions');
  const save = box.getByRole('button');
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(box).toContainText('Шүүлтүүр сонговол хайлтаа хадгалж, тохирох шинэ зарын мэдэгдэл авах боломжтой.');
    await expect(save, String(width)).toHaveCount(0);
    const [words, saved] = await Promise.all([box.locator('p'), box.locator('.saved-link')].map(async item => (await item.boundingBox())!));
    // On a phone the link stands alone under the words, so it starts where they start.
    if (width < 700) expect(Math.abs(saved.x - words.x), String(width)).toBeLessThanOrEqual(1);
    expect(await overflow(page), String(width)).toBe(0);
  }
  await page.getByRole('searchbox').fill('цагаан');
  await expect(save).toHaveText('Хайлтыг хадгалах');
  await expect(box).toContainText('Хайлтаа хадгалбал тохирох шинэ зар гарахад мэдэгдэнэ.');
  await page.getByRole('searchbox').fill('');
  await expect(save).toHaveCount(0);
});

test('the phone sign stands clear of the clinic number', async ({ page }) => {
  await prepare(page);
  await page.goto('/clinics');
  const phone = page.locator('.clinic-card .phone-list a').first();
  await expect(phone).toBeVisible();
  const gap = await phone.evaluate(link => {
    const words = document.createRange();
    words.selectNodeContents(link.lastChild!);
    return words.getBoundingClientRect().x - link.querySelector('svg')!.getBoundingClientRect().right;
  });
  expect(gap).toBeGreaterThanOrEqual(8 - 0.1);
});
