import { test, expect } from './fixtures';

const id = '00000000-0000-4000-8000-000000000001';
const pet = {
  id, status: 'lost', name: 'Бамбар', type: 'Нохой', breed: '', color: 'шаргал', place: 'Туршилтын талбай', district: 'Хан-Уул',
  phone: '', phone_hidden: true, has_reward: false, reward: null, photo_url: null, color_signature: null, lat: null, lng: null,
  resolved: false, created_by: '00000000-0000-4000-8000-000000000002', created_at: '2026-12-20T00:00:00Z', is_hidden: false, archived_at: null,
};

test('English shows Latin district names and still filters by the stored name', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/rest/v1/pets?*', route => {
    requests.push(decodeURIComponent(route.request().url()));
    return route.fulfill({ json: route.request().headers().accept.includes('object') ? pet : [pet] });
  });
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
  await page.addInitScript(() => { localStorage.setItem('mur-lang', 'en'); localStorage.setItem('mur-analytics-consent', 'declined'); });

  await page.goto('/listings?district=' + encodeURIComponent('Хан-Уул'));
  await expect(page.locator('.pet-card').filter({ hasText: 'Бамбар' }).locator('.place').first()).toHaveText('Khan-Uul');
  const filter = page.locator('#listing-district');
  await expect(filter).toHaveValue('Хан-Уул');
  await expect(filter.locator('option:checked')).toHaveText('Khan-Uul');
  expect(requests.some(url => url.includes('district=eq.Хан-Уул'))).toBe(true);

  await page.goto('/pets/' + id);
  await expect(page.locator('.location-summary')).toHaveText('Khan-Uul');

  await page.goto('/clinics');
  const more = page.locator('.clinic-directory .filter-toggle');
  await expect(page.locator('.clinic-card .opening').first()).toBeVisible();
  if (await more.isVisible()) await more.click();
  await page.locator('#clinic-district').selectOption('Хан-Уул');
  await expect(page.locator('.clinic-card .district').first()).toHaveText('Khan-Uul');
});

for (const lang of ['mn', 'en']) {
  test(`the sighting place buttons and example fit a small phone in ${lang}`, async ({ page }) => {
    await page.route('**/rest/v1/pets?*', route => route.fulfill({ json: route.request().headers().accept.includes('object') ? pet : [pet] }));
    await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
    await page.addInitScript(value => { localStorage.setItem('mur-lang', value); localStorage.setItem('mur-analytics-consent', 'declined'); }, lang);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`/pets/${id}#sighting-form`);
    const spare = await page.locator('#sighting-place').evaluate((input: HTMLInputElement) => {
      const style = getComputedStyle(input), context = document.createElement('canvas').getContext('2d')!;
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - context.measureText(input.placeholder).width;
    });
    expect(spare).toBeGreaterThanOrEqual(0);
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 640 });
      const choices = await page.locator('.place-choices button').evaluateAll(items => items.map(item => item.getBoundingClientRect().height));
      expect(choices).toHaveLength(2);
      // One line of text keeps a button at its smallest height.
      for (const height of choices) expect(height, `${width}px`).toBeLessThan(50);
    }
  });
}
