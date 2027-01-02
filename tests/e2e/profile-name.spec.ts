import { test, expect } from './fixtures';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { createAdminClient } from '../../lib/supabaseAdmin';

test('a person changes their own name and photo from the profile page', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const admin = createAdminClient();
  const email = `profile-name-${randomUUID()}@example.com`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { display_name: 'Б. Болд' } });
  if (created.error || !created.data.user) throw new Error('Could not create a local profile account');
  const id = created.data.user.id;
  const saved = async () => (await admin.from('profiles').select('display_name,avatar_url').eq('id', id).single()).data;
  try {
    await page.addInitScript(() => { localStorage.setItem('mur-lang', 'mn'); localStorage.setItem('mur-analytics-consent', 'declined'); });
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo: 'http://localhost:3000/auth/complete' } });
    await page.goto(link.data.properties!.action_link);
    // The name was chosen already, so sign-in does not ask again.
    await expect(page).toHaveURL('/', { timeout: 15_000 });

    await page.goto('/profile');
    await expect(page.locator('#profile-name')).toHaveText('Б. Болд', { timeout: 15_000 });
    await page.getByRole('link', { name: 'Нэр, зургаа солих' }).click();
    const surname = page.getByLabel('Овог', { exact: true });
    const given = page.getByLabel('Нэр', { exact: true });
    await expect(surname).toHaveValue('Б.', { timeout: 15_000 });
    await expect(given).toHaveValue('Болд');
    await page.screenshot({ path: testInfo.outputPath('edit.png') });

    // A phone photo is over the 2 MB limit and is made smaller before it is sent.
    const noise = Buffer.alloc(1800 * 1800 * 3, Uint8Array.from({ length: 9973 }, (_, n) => (n * n * 31) % 251));
    const photo = await sharp(noise, { raw: { width: 1800, height: 1800, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
    expect(photo.length).toBeGreaterThan(2 * 1024 * 1024);
    await page.locator('input[type="file"]').setInputFiles({ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: photo });
    await expect.poll(async () => (await saved())?.avatar_url ?? '', { timeout: 15_000 }).toContain(`${id}/avatar.jpg`);
    const stored = await admin.storage.from('avatars').download(`${id}/avatar.jpg`);
    expect((await sharp(Buffer.from(await stored.data!.arrayBuffer())).metadata()).width).toBe(512);

    await given.fill('99112233');
    await page.getByRole('button', { name: 'Хадгалах', exact: true }).click();
    await expect(given).toBeFocused();
    await expect(page.getByText('Үсгээр бичнэ үү.')).toBeVisible();
    expect((await saved())?.display_name).toBe('Б. Болд');

    await surname.fill('Дорж');
    await given.fill('Сараа');
    await page.getByRole('button', { name: 'Хадгалах', exact: true }).click();
    await expect(page).toHaveURL('/profile', { timeout: 15_000 });
    await expect(page.locator('#profile-name')).toHaveText('Дорж Сараа', { timeout: 15_000 });
    await page.goto(`/users/${id}`);
    await expect(page.locator('#profile-name')).toHaveText('Дорж Сараа', { timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  } finally {
    await admin.storage.from('avatars').remove([`${id}/avatar.jpg`]);
    const removed = await admin.auth.admin.deleteUser(id);
    await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
    if (removed.error) throw new Error('Could not clean up the local profile account');
  }
});
