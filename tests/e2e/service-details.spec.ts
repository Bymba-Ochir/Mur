import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';
import type { AxeResults } from 'axe-core';

const id = '00000000-0000-4000-8000-000000000001', owner = '00000000-0000-4000-8000-000000000002';
const row = {
  id, status: 'approved', moderation_status: 'approved', name: 'Булган', type: 'Муур', pet_type: 'Муур', breed: '', description: 'Эелдэг, гэрт дассан.', age: '4 сар',
  gender: 'Эмэгтэй', district: 'Хан-Уул', place: '15-р хороо', phone: '88776655', phone_hidden: false, price: 25000, photo_url: null, lat: null, lng: null,
  archived_at: null, adopted: false, experience: '2 жил', availability: 'Ажлын өдөр', created_by: owner, user_id: owner, created_at: '2026-12-20T00:00:00Z',
};
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

for (const path of ['/adoptions/', '/sitting/', '/profiles/adoption/']) {
  test(`${path} keeps its actions by the photo and its words readable`, async ({ page }) => {
    await page.route(/\/rest\/v1\//, route => {
      const table = new URL(route.request().url()).pathname.split('/').at(-1);
      if (table !== 'adoptions' && table !== 'sitting_listings') return route.fulfill({ json: [] });
      return route.fulfill({ json: route.request().headers().accept?.includes('object') ? row : [row] });
    });
    await page.addInitScript(() => {
      localStorage.setItem('mur-lang', 'mn');
      localStorage.setItem('mur-theme', 'dark');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-install-dismissed', '1');
    });
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path + id);
      const share = page.getByRole('button', { name: 'Хуваалцах' });
      await expect(share).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      // The way back starts where the text below it starts.
      const back = await page.locator('.detail-back .btn-base').boundingBox();
      const shell = await page.locator('.detail-back').boundingBox();
      expect(Math.abs(back!.x - shell!.x)).toBeLessThan(2);
      const contact = page.locator('.media-actions .contact-shortcut');
      if (path === '/profiles/adoption/' || width > 900) { await expect(contact).toBeHidden(); continue; }
      const [a, b] = [await contact.boundingBox(), await share.boundingBox()];
      expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
      // Phones scale the page, so 44 px can come back as 43.99997.
      expect(Math.round(a!.height)).toBeGreaterThanOrEqual(44);
    }
    await page.evaluate(axe);
    const found = await page.evaluate(async () => {
      const run = (window as unknown as { axe: { run: (root: Document, options: object) => Promise<AxeResults> } }).axe;
      await Promise.all(document.getAnimations().filter(item => item.effect?.getComputedTiming().iterations !== Infinity).map(item => item.finished.catch(() => undefined)));
      const { violations } = await run.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] });
      return violations.map(({ id: rule, nodes }) => `${rule}: ${nodes[0].target.join(' ')}`);
    });
    expect(found).toEqual([]);
  });
}
