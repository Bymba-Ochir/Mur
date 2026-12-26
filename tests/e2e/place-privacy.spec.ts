import { test, expect } from './fixtures';

const id = '00000000-0000-4000-8000-000000000001', owner = '00000000-0000-4000-8000-000000000002';
const row = {
  id, status: 'lost', name: 'Бамбар', type: 'Нохой', pet_type: 'Нохой', breed: '', color: 'шаргал', description: 'Жишээ зар', age: '', gender: 'Эр',
  district: 'Хан-Уул', place: '15-р хороо туршилт 9-р гудамж 987 тоот', phone: '', phone_hidden: true, has_reward: false, reward: null, price: null,
  photo_url: null, lat: null, lng: null, resolved: false, is_hidden: false, archived_at: null, adopted: false,
  created_by: owner, user_id: owner, created_at: '2026-12-20T00:00:00Z',
};

// Listings published before the rule still hold the full text, so every page has to leave the number out.
for (const path of ['/pets/', '/adoptions/', '/profiles/adoption/', '/sitting/']) {
  test(`${path} shows the khoroo without the home number`, async ({ page }) => {
    await page.route(/\/rest\/v1\/(pets|adoptions|sitting_listings)\?/, route =>
      route.fulfill({ json: route.request().headers().accept.includes('object') ? row : [row] }));
    await page.route(/\/rest\/v1\/\w+_photos\?/, route => route.fulfill({ json: [] }));
    await page.addInitScript(() => localStorage.setItem('mur-analytics-consent', 'declined'));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path + id);
    await expect(page.getByText('15-р хороо').first()).toBeVisible();
    await expect(page.locator('body')).not.toContainText('987');
    await expect(page.locator('body')).not.toContainText('9-р гудамж');
  });
}
