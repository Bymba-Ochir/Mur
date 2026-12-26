import { test, expect } from './fixtures';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { Session } from '@supabase/supabase-js';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';
import { ownedPetPhotoStoragePath } from '../../lib/storageObjectPath';

let session: Session;
let userId: string | null = null;
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1cAAAAASUVORK5CYII=', 'base64');
test.beforeEach(async () => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('Local Supabase required');
  const email = `my-pet-identity-${randomUUID()}@example.com`;
  const password = `Local-${randomUUID()}!`;
  const created = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Local test user could not be created');
  userId = created.data.user.id;
  const signedIn = await createPublicClient().auth.signInWithPassword({ email, password });
  if (signedIn.error || !signedIn.data.session) throw new Error('Local test sign-in failed');
  session = signedIn.data.session;
});
test.afterEach(async () => {
  if (!userId) return;
  const id = userId;
  userId = null;
  const admin = createAdminClient();
  const rows = await admin.from('my_pets').select('photo_url').eq('user_id', id);
  if (rows.error) throw rows.error;
  const paths = (rows.data ?? []).map(row => ownedPetPhotoStoragePath(row.photo_url, id, process.env.NEXT_PUBLIC_SUPABASE_URL)).filter((path): path is string => Boolean(path));
  if (paths.length) {
    const removed = await admin.storage.from('pet-photos').remove(paths);
    if (removed.error) throw removed.error;
  }
  const deleted = await admin.auth.admin.deleteUser(id);
  if (deleted.error) throw deleted.error;
});

for (const scenario of [{ width: 390, theme: 'light' }, { width: 1440, theme: 'dark' }]) {
  test(`saved pet identity transfers into a lost report at ${scenario.width}px ${scenario.theme}`, async ({ page, baseURL }, testInfo) => {
    const site = new URL(baseURL ?? 'http://localhost:3000');
    if (!['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Local app required');
    await page.setViewportSize({ width: scenario.width, height: 900 });
    await page.addInitScript(({ token, theme }) => {
      localStorage.setItem('sb-127-auth-token', JSON.stringify(token));
      localStorage.setItem('mur-onboarding-v2-seen', '1');
      localStorage.setItem('mur-analytics-consent', 'declined');
      localStorage.setItem('mur-theme', theme);
    }, { token: session, theme: scenario.theme });
    await page.goto('/profile');
    const stats = page.locator('.profile-stats > div');
    await expect(stats).toHaveCount(4);
    const tops = await stats.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    // «12-р сарын 26» moves to the next line as a whole.
    expect(await page.locator('.profile-since').evaluate(line => {
      const text = [...line.childNodes].find(node => node.nodeType === Node.TEXT_NODE)!;
      const range = document.createRange();
      range.setStart(text, text.textContent!.search(/\d+-\u2060р/));
      range.setEnd(text, text.textContent!.length);
      return range.getClientRects().length;
    })).toBe(1);
    await page.goto('/my-pets');
    await expect(page.locator('.quick-actions > *')).toHaveCount(2);
    const heights = await page.locator('.quick-actions > *').evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().height)));
    expect(new Set(heights).size).toBe(1);
    const name = 'Туршилт ' + scenario.width;
    await expect(page.getByText('Одоогоор амьтан бүртгээгүй байна.', { exact: true })).toBeVisible();
    const form = page.locator('#add-pet-section .registration-form');
    await expect(form).toBeVisible();
    await form.getByLabel('Амьтны нэр *', { exact: true }).fill(name);
    await form.getByLabel('Онцгой шинж тэмдэг', { exact: true }).fill('Цээж цагаан');
    await form.getByLabel('Зураг', { exact: true }).setInputFiles({ name: 'pet.png', mimeType: 'image/png', buffer: image });
    await expect(form.locator('img')).toBeVisible();
    await expect(form.getByRole('button', { name: '+ Нэмэх', exact: true })).toBeEnabled();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath('registration.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await form.getByRole('button', { name: '+ Нэмэх', exact: true }).click();
    const card = page.locator('.pet-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
    await expect(card).toContainText('Цээж цагаан');
    await expect(card.locator('img')).toBeVisible();
    // The health button leads; edit, profile and delete wait behind «Бусад үйлдэл».
    await expect(card.locator('.pet-actions .btn-base[data-variant="primary"]:visible')).toHaveCount(1);
    const remove = card.getByRole('button', { name: name + ' — Устгах', exact: true });
    const more = card.getByRole('button', { name: 'Бусад үйлдэл', exact: true });
    await expect(remove).toBeHidden();
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(card.getByRole('link', { name: 'Амьтны бүртгэл харах', exact: true })).toBeVisible();
    await remove.click();
    const confirm = page.getByRole('dialog', { name: 'Амьтан устгах', exact: true });
    await expect(confirm).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    if (scenario.width === 390) expect((await card.boundingBox())!.x).toBeCloseTo(16, 0);
    await card.getByRole('button', { name: 'Амьтны мэдээлэл засах', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Амьтны мэдээлэл засах', exact: true });
    await dialog.getByLabel('Онцгой шинж тэмдэг', { exact: true }).fill('Зүүн чих сэтэрхий');
    await dialog.getByRole('button', { name: 'Хадгалах', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(card).toContainText('Зүүн чих сэтэрхий');
    await card.getByRole('link', { name: 'Алдсан зар үүсгэх', exact: true }).click();
    await page.getByRole('button', { name: name + ' — Мэдээллийг ашиглах', exact: true }).click();
    await expect(page.locator('.selected-photo img')).toHaveCount(1);
    await expect(page.getByLabel('Нэр (мэдэх бол)', { exact: true })).toHaveValue(name);
    await expect(page.getByLabel('Онцгой шинж тэмдэг *', { exact: true })).toHaveValue('Зүүн чих сэтэрхий');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.locator('.form-layout').screenshot({ path: testInfo.outputPath('prefilled-report.png') });
    await expect(page).toHaveURL(/\/report-lost\?myPetId=/);
  });
}
