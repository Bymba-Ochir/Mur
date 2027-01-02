import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { APIRequestContext, Page } from '@playwright/test';
import sharp from 'sharp';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { test, expect } from './fixtures';

const mailpit = 'http://127.0.0.1:54324';
const next = (page: Page) => page.getByRole('button', { name: 'Дараах', exact: true }).click();
const publish = (page: Page) => page.getByRole('button', { name: 'Нэвтрээд нийтлэх', exact: true });
const account = { id: '', email: '' };
let messageId: string | undefined;

test.beforeEach(async ({ page, baseURL }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const site = new URL(baseURL ?? 'http://localhost:3000');
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321' || site.origin !== 'http://localhost:3000') {
    throw new Error('Guest report tests require local Supabase and the local app on port 3000');
  }
  await page.context().addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-onboarding-v2-seen', '1');
    localStorage.setItem('mur-install-dismissed', '1');
    localStorage.setItem('mur-analytics-consent', 'declined');
  });
  await page.context().route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
    contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
    body: 'export const env={};export async function pipeline(){return async (_,labels)=>[{label:labels[0],score:1}]}',
  }));
  await page.context().route('**/api/pets/*/image-processing', route => route.fulfill({ status: 202, json: {} }));
});

async function fill(page: Page, color: string) {
  await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
  await page.locator('#photo-input').setInputFiles({
    name: 'pet.jpg', mimeType: 'image/jpeg',
    buffer: await sharp({ create: { width: 64, height: 48, channels: 3, background: '#8b5a2b' } }).jpeg().toBuffer(),
  });
  await expect(page.locator('.selected-photo img')).toHaveCount(1);
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill(color);
  await next(page);
  await page.locator('#pet-district').selectOption({ label: 'Налайх' });
  await page.locator('#pet-place').fill('Туршилтын талбай 101 тоот');
  await next(page);
  await page.locator('#pet-phone-hidden').check();
}

/** Opens only the message sent to this test's own address and never prints its one-time link. */
async function signInLink(request: APIRequestContext, email: string) {
  await expect.poll(async () => {
    const found = await (await request.get(`${mailpit}/api/v1/search`, { params: { query: `to:${email}`, limit: 5 } })).json() as { messages: { ID: string }[] };
    messageId = found.messages[0]?.ID;
    return Boolean(messageId);
  }, { timeout: 15_000 }).toBe(true);
  const { HTML } = await (await request.get(`${mailpit}/api/v1/message/${messageId}`)).json() as { HTML: string };
  const link = [...HTML.matchAll(/href=["']([^"']+)["']/gi)].map(match => match[1].replace(/&amp;/g, '&'))
    .find(url => url.startsWith('http://127.0.0.1:54321/auth/v1/verify'));
  if (!link) throw new Error('The local message did not contain a sign-in link');
  return link;
}

test('a report filled while signed out survives an email sign-in and is published once', async ({ page, context, request }) => {
  test.setTimeout(90_000);
  const admin = createAdminClient();
  account.email = `guest-report-${randomUUID()}@example.com`;
  const created = await admin.auth.admin.createUser({ email: account.email, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('Could not create a local guest report account');
  account.id = created.data.user.id;
  const color = `Хар халзан ${randomUUID().slice(0, 8)}`;
  try {
    await page.goto('/report-lost');
    await fill(page, color);
    await publish(page).click();
    const dialog = page.getByRole('dialog', { name: /Нэвтрэх/ });
    await expect(dialog).toContainText('Бөглөсөн зар хадгалагдсан.');
    // Closing the dialog returns to the same step with everything in place.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('.report-summary')).toContainText(color);
    await publish(page).click();
    await dialog.locator('#login-email').fill(account.email);
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog.getByRole('status')).toBeVisible();

    const link = await signInLink(request, account.email);
    await page.close();
    const signedIn = await context.newPage();
    await signedIn.goto(link);
    // A new account is asked for a name first, and the report waits behind it.
    await expect(signedIn.getByRole('heading', { name: 'Овог, нэрээ бичнэ үү' })).toBeVisible({ timeout: 15_000 });
    await signedIn.getByLabel('Овог', { exact: true }).fill('Б.');
    await signedIn.getByLabel('Нэр', { exact: true }).fill('Туршилт');
    await signedIn.getByRole('button', { name: 'Хадгалаад үргэлжлүүлэх' }).click();
    await expect(signedIn).toHaveURL('/report-lost');
    expect((await admin.from('profiles').select('display_name').eq('id', account.id).single()).data?.display_name).toBe('Б. Туршилт');
    // Opens on the last step without asking, and nothing is published before the person agrees.
    await expect(signedIn.getByText('Нэвтэрлээ. Зараа шалгаад нийтэлнэ үү.')).toBeVisible();
    await expect(signedIn.locator('.report-summary')).toContainText(color);
    await expect(signedIn.locator('.report-summary')).toHaveText(/Налайх · Туршилтын талбай$/);
    await expect(signedIn.locator('#pet-phone-hidden')).toBeChecked();
    expect((await admin.from('pets').select('id').eq('created_by', account.id)).data).toEqual([]);

    await signedIn.locator('.form-submit').click();
    await expect(signedIn.locator('#report-success-title')).toBeVisible();
    // The home number never reaches the public table.
    const rows = await admin.from('pets').select('status,color,district,place,phone_hidden').eq('created_by', account.id);
    expect(rows.data).toEqual([{ status: 'lost', color, district: 'Налайх', place: 'Туршилтын талбай', phone_hidden: true }]);
    expect((await admin.storage.from('pet-photos').list(`${account.id}/lost`)).data).toHaveLength(1);

    await signedIn.reload();
    await expect(signedIn.locator('#pet-color')).toHaveValue('');
    await expect(signedIn.getByRole('heading', { name: 'Өмнөх зараа үргэлжлүүлэх үү?' })).toHaveCount(0);
  } finally {
    const files = await admin.storage.from('pet-photos').list(`${account.id}/lost`);
    if (files.data?.length) await admin.storage.from('pet-photos').remove(files.data.map(file => `${account.id}/lost/${file.name}`));
    await admin.from('pets').delete().eq('created_by', account.id);
    const removed = await admin.auth.admin.deleteUser(account.id);
    await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${account.id}`);
    if (messageId) await request.delete(`${mailpit}/api/v1/messages`, { data: { IDs: [messageId] } });
    if (removed.error) throw new Error('Could not clean up the local guest report account');
  }
});

test('a signed-out report survives a reload and can be started over', async ({ page }) => {
  await page.goto('/report-found');
  await fill(page, 'Цагаан толботой');
  await expect(page.locator('.draft-status')).toHaveText('Ноорог энэ төхөөрөмж дээр хадгалагдлаа.');
  await page.reload();
  await expect(page.getByText('Ноорог энэ төхөөрөмжид 1 хоног хадгалагдана.')).toBeVisible();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
  await expect(page.locator('.report-summary')).toContainText('Цагаан толботой');
  await page.reload();
  await page.getByRole('button', { name: 'Шинээр эхлэх', exact: true }).click();
  await expect(page.locator('#pet-color')).toHaveValue('');
  await expect(page.locator('.selected-photo')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#photo-input')).toBeAttached();
  await expect(page.getByRole('heading', { name: 'Өмнөх зараа үргэлжлүүлэх үү?' })).toHaveCount(0);
});
