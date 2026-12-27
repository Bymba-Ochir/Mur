import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

const pet = {
  id: '00000000-0000-4000-8000-000000000001', status: 'lost', name: 'Бамбар', type: 'Нохой', breed: '', color: 'шаргал', place: 'Туршилтын талбай', district: 'Баянзүрх',
  phone: '', phone_hidden: true, has_reward: false, reward: null, photo_url: null, color_signature: null, lat: null, lng: null,
  resolved: false, created_by: '00000000-0000-4000-8000-000000000002', created_at: '2026-12-20T00:00:00Z', is_hidden: false, archived_at: null,
};

async function prepare(page: Page, lang = 'mn') {
  await page.addInitScript(value => {
    localStorage.setItem('mur-lang', value);
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('mur-install-dismissed', '1');
  }, lang);
  await page.route('**/rest/v1/pets?*', route => route.fulfill({
    json: route.request().headers().accept.includes('object') ? pet : [pet],
  }));
  await page.route('**/rest/v1/pet_photos?*', route => route.fulfill({ json: [] }));
}

test('"I saw a pet" and "All listings" look like two different pages', async ({ page, isMobile }) => {
  await prepare(page);
  const heading = page.getByRole('heading', { level: 1 });
  const invite = page.getByRole('complementary', { name: 'Харсан амьтан чинь энд алга уу?' });
  const current = page.locator('.nav-links a[aria-current="page"]');
  const fill = () => page.locator('.card-sighting').first().evaluate(element => getComputedStyle(element).backgroundColor);

  await page.goto('/listings?status=lost&seen=1');
  await expect(heading).toHaveText('Харсан амьтнаа олох');
  await expect(page).toHaveTitle('Харсан амьтнаа олох | МӨР');
  await expect(page.locator('.pet-card')).toHaveCount(1);
  // A sighting without a listing still has somewhere to go, on phones too.
  await expect(invite.getByRole('link')).toHaveText(['Амьтан олсон']);
  await expect(invite.getByRole('link')).toBeVisible();
  if (!isMobile) await expect(current).toHaveText(['Амьтан харсан']);
  const strong = await fill();

  // The visit keeps its purpose after a listing was opened.
  await page.locator('.pet-card a').first().click();
  await page.getByRole('link', { name: 'Жагсаалт руу буцах' }).click();
  await expect(heading).toHaveText('Харсан амьтнаа олох');

  if (!isMobile) {
    await page.locator('.nav-links').getByRole('link', { name: 'Бүх зар', exact: true }).click();
    await expect(current).toHaveText(['Бүх зар']);
  } else await page.goto('/listings');
  await expect(heading).toHaveText('Алдсан, олдсон амьтад');
  await expect(page).toHaveTitle('Алдсан, олдсон амьтад | МӨР');
  await expect(invite).toHaveCount(0);
  expect(await fill()).not.toBe(strong);
});

test('the header has room for everything while signed in', async ({ page, baseURL, isMobile }) => {
  test.skip(isMobile, 'Phones keep these links in the menu');
  loadEnvConfig(resolve(__dirname, '../..'), true);
  if (!['127.0.0.1', 'localhost'].includes(new URL(baseURL ?? 'http://localhost:3000').hostname)
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('This test requires a local app and database');
  const admin = createAdminClient();
  const email = `long-account-name-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Header fixture account failed');
  const id = created.data.user.id;
  try {
    const signed = await createPublicClient().auth.signInWithPassword({ email, password });
    if (signed.error || !signed.data.session) throw new Error('Header fixture login failed');
    await prepare(page);
    await page.addInitScript(session => localStorage.setItem('sb-127-auth-token', JSON.stringify(session)), signed.data.session);
    // Three digits is the widest the unread count gets.
    await page.route('**/rest/v1/notifications?*', route => route.request().method() === 'HEAD'
      ? route.fulfill({ status: 200, headers: { 'content-range': '0-0/250', 'access-control-expose-headers': 'content-range', 'access-control-allow-origin': '*' } })
      : route.continue());
    for (const lang of ['mn', 'en']) {
      await page.goto('/listings');
      await page.evaluate(value => localStorage.setItem('mur-lang', value), lang);
      await page.addInitScript(value => localStorage.setItem('mur-lang', value), lang);
      await page.reload();
      await expect(page.locator('.user-pill')).toBeVisible();
      await expect(page.locator('.notification-badge')).toHaveText('99+');
      for (const width of [1041, 1100, 1180, 1239, 1240, 1366, 1920]) {
        await page.setViewportSize({ width, height: 800 });
        const parts = await page.locator('.navbar').evaluate(bar => {
          const boxes = [...bar.querySelectorAll('.brand, .nav-link, .nav-tool-link, .lang-btn, .theme-btn, .nav-feedback button, .user-pill')]
            .map(element => element.getBoundingClientRect()).filter(box => box.width);
          return { gaps: boxes.slice(1).map((box, index) => Math.round(box.left - boxes[index].right)), over: Math.round(boxes.at(-1)!.right - bar.getBoundingClientRect().right) };
        });
        expect(Math.min(...parts.gaps), `${lang} ${width}: ${parts.gaps}`).toBeGreaterThanOrEqual(0);
        expect(parts.over, `${lang} ${width}`).toBeLessThanOrEqual(1);
      }
    }
    await page.locator('.user-pill').click();
    await expect(page.locator('.dropdown-identity small')).toHaveText(email);
  } finally {
    const removed = await admin.auth.admin.deleteUser(id);
    if (removed.error) throw removed.error;
    await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
  }
});
