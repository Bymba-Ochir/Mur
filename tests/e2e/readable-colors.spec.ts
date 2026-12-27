import { test, expect } from './fixtures';

const listing = {
  id: '5a70755d-d0fb-4123-a074-097719d4c351', name: 'Ердийн зарын жишээ', type: 'Нохой', status: 'lost', district: 'Баянзүрх',
  place: 'Цэцэрлэг', color: 'Шаргал', phone_hidden: true, has_reward: true, resolved: false,
  created_by: '5a70755d-d0fb-4123-a074-097719d4c352', created_at: '2026-11-07T00:00:00Z',
};

const pages = [
  { path: '/clinics', selectors: [
    '.analytics-notice a', '.analytics-notice .accept', '.analytics-notice .decline', '.district', '.opening', 'dt', '.phone-list a', '.clinic-note', '.services li',
    '.clinic-actions .btn-base', '.data-notice p', '.clinic-more', '.clinic-source summary', '.clinic-source li', '.clinic-source a',
  ] },
  { path: '/report-lost', selectors: ['.draft-status', '.guest-note span'] },
  { path: '/assistant', selectors: ['.hub-tabs button', '.disclaimer', '.context-disclosure summary', '.message-text', '.suggestions button'] },
  { path: '/adoptions', selectors: ['.page-header .btn-base', '.empty-links .btn-base', '.empty-title'] },
  { path: '/sitting', selectors: ['.page-header .btn-base', '.empty-links .btn-base', '.empty-title'] },
  { path: '/listings', selectors: ['.nav-report-trigger', '.filter-toggle', '.photo-toggle', '.saved-link', '.card-sighting', '.pet-card .reward'] },
  { path: `/pets/${listing.id}`, selectors: ['.detail-status', '.detail-reward', '.owner-link'] },
];

for (const theme of ['light', 'dark']) {
  test(`changed phone screens keep readable text in ${theme} mode`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(value => {
      localStorage.setItem('mur-theme', value);
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-install-dismissed', '1');
    }, theme);
    // Other tests add listings to the shared local database; these two screens are checked while empty.
    await page.route(/127\.0\.0\.1:54321\/rest\/v1\/(rpc\/)?\w*(adoption|sitting)\w*/, route => route.fulfill({ json: [] }));
    await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
    await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: route.request().headers().accept?.includes('object') ? listing : [listing] }));
    for (const { path, selectors } of pages) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator(selectors.at(-1)!).first()).toBeAttached();
      const results = await page.evaluate(async list => {
        document.querySelectorAll('details').forEach(details => { details.open = true; });
        await Promise.all(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => undefined)));
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const context = canvas.getContext('2d', { willReadFrequently: true })!;
        // Paint every background from the page down to the text, then read the real colour.
        const paint = (colors: string[]) => {
          context.clearRect(0, 0, 1, 1);
          for (const color of colors) { context.fillStyle = color; context.fillRect(0, 0, 1, 1); }
          return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const luminance = (rgb: number[]) => {
          const [r, g, b] = rgb.map(x => x / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
          return r * 0.2126 + g * 0.7152 + b * 0.0722;
        };
        return list.map(selector => {
          let lowest = Infinity;
          let size = Infinity;
          for (const element of document.querySelectorAll(selector)) {
            const layers: string[] = [];
            for (let node: Element | null = element; node; node = node.parentElement) layers.unshift(getComputedStyle(node).backgroundColor);
            const style = getComputedStyle(element);
            const text = luminance(paint([...layers, style.color]));
            const back = luminance(paint(layers));
            lowest = Math.min(lowest, (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05));
            size = Math.min(size, parseFloat(style.fontSize));
          }
          return { selector, lowest, size };
        });
      }, selectors);
      for (const { selector, lowest, size } of results) {
        expect(lowest, `${path} ${selector} is present`).not.toBe(Infinity);
        expect(lowest, `${path} ${selector} contrast`).toBeGreaterThanOrEqual(4.5);
        expect(size, `${path} ${selector} text size`).toBeGreaterThanOrEqual(13);
      }
      for (const link of ['.saved-link', '.owner-link'].filter(selector => selectors.includes(selector))) {
        await expect(page.locator(`${link} svg`), `${path} ${link} looks like a link`).toBeVisible();
      }
    }
  });
}

test('no link or small action is underlined, and the lone ones keep an arrow', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: route.request().headers().accept.includes('object') ? listing : [listing] }));
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
  for (const path of ['/', '/listings', `/pets/${listing.id}`, '/clinics', '/privacy', '/assistant', '/report-lost', '/no-such-page']) {
    await page.goto(path);
    await expect(page.locator('main, [role="main"]').first()).toBeVisible();
    if (path === '/') await page.locator('.home-faq summary').first().click();
    const underlined = await page.locator('a, button').evaluateAll(items => items
      .filter(item => [item, ...item.querySelectorAll('*')].some(part => getComputedStyle(part).textDecorationLine.includes('underline')))
      .map(item => item.textContent));
    expect(underlined, path).toEqual([]);
    for (const link of await page.locator('.text-link:visible').all()) {
      await expect(link.locator('svg')).toBeVisible();
      expect((await link.boundingBox())!.height).toBeGreaterThan(43.9);
    }
  }
  await page.goto('/');
  await expect(page.locator('.text-link:visible')).toHaveCount(2);
});

test('the chosen tab stands out in both themes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
  for (const theme of ['light', 'dark']) {
    await page.addInitScript(value => localStorage.setItem('mur-theme', value), theme);
    await page.goto('/assistant');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const difference = await page.locator('.hub-tabs').evaluate(async tabs => {
      await Promise.all(document.getAnimations().filter(item => item.effect?.getComputedTiming().iterations !== Infinity).map(item => item.finished.catch(() => undefined)));
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const paint = (...colors: string[]) => {
        for (const color of colors) { pen.fillStyle = color; pen.fillRect(0, 0, 1, 1); }
        return [...pen.getImageData(0, 0, 1, 1).data];
      };
      const bar = getComputedStyle(tabs).backgroundColor;
      const plain = paint(bar), chosen = paint(bar, getComputedStyle(tabs.querySelector('[aria-selected="true"]')!).backgroundColor);
      return Math.max(...plain.map((value, index) => Math.abs(value - chosen[index])));
    });
    expect(difference, theme).toBeGreaterThanOrEqual(10);
  }
});

test('the first listing starts in the upper part of a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  });
  await page.route('http://127.0.0.1:54321/rest/v1/pet_photos?**', route => route.fulfill({ json: [] }));
  await page.route('http://127.0.0.1:54321/rest/v1/pets?**', route => route.fulfill({ json: [{
    id: '5a70755d-d0fb-4123-a074-097719d4c350',
    name: 'Ердийн зарын жишээ', type: 'Нохой', status: 'lost', district: 'Баянзүрх',
    created_at: '2026-11-07T00:00:00Z',
  }] }));
  await page.goto('/listings');
  const card = page.locator('.pet-card').first();
  await expect(card).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Зар хайх' })).toBeVisible();
  expect((await card.boundingBox())!.y).toBeLessThan(340);
});
