import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import type { Session } from '@supabase/supabase-js';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

const warning = 'Амьтныг биечлэн харахаас өмнө мөнгө бүү шилжүүлээрэй.';

test.beforeEach(async ({ page }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('These tests require the local database');
  await page.addInitScript(() => { localStorage.setItem('mur-lang', 'mn'); localStorage.setItem('mur-analytics-consent', 'declined'); });
});

async function account(): Promise<{ id: string; session: Session }> {
  const email = `trust-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
  const created = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true });
  const signed = await createPublicClient().auth.signInWithPassword({ email, password });
  if (!created.data.user || !signed.data.session) throw new Error('Trust fixture account failed');
  return { id: created.data.user.id, session: signed.data.session };
}

async function remove(ids: string[]) {
  const admin = createAdminClient();
  for (const id of ids) {
    await admin.from('pets').delete().eq('created_by', id);
    await admin.auth.admin.deleteUser(id);
    await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
  }
}

/** Only an administrator may delete feedback, so the test removes its own message as one. */
async function discardFeedback(reader: { id: string; session: Session }, message: string) {
  const admin = createAdminClient();
  await admin.from('admins').upsert({ user_id: reader.id });
  const client = createPublicClient();
  await client.auth.setSession(reader.session);
  const { data } = await admin.from('site_feedback').select('id').eq('message', message);
  for (const { id } of data ?? []) {
    const { error } = await client.rpc('admin_delete_feedback', { target_id: id });
    if (error) throw error;
  }
  // The audit trail keeps an administrator's account from being removed.
  await admin.from('admin_audit_logs').delete().eq('admin_id', reader.id);
}

const signIn = (page: Page, session: Session) => page.addInitScript(auth => localStorage.setItem('sb-127-auth-token', JSON.stringify(auth)), session);
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('whoever could be asked for money before meeting is warned, and nobody else', async ({ page, browser, baseURL }, testInfo) => {
  test.setTimeout(90_000);
  const admin = createAdminClient();
  const [owner, visitor] = [await account(), await account()];
  const [lost, found, conversation] = [randomUUID(), randomUUID(), randomUUID()];
  const guest = await browser.newContext({ baseURL });
  try {
    const row = { created_by: owner.id, type: 'Муур', color: 'Бор', district: 'Баянзүрх', place: 'Туршилт', phone: '', phone_hidden: true };
    expect((await admin.from('pets').insert([{ ...row, id: lost, status: 'lost' }, { ...row, id: found, status: 'found' }])).error).toBeNull();
    expect((await admin.from('conversations').insert({ id: conversation, pet_id: lost, initiator_id: visitor.id, owner_id: owner.id })).error).toBeNull();

    await signIn(page, owner.session);
    await page.goto(`/pets/${lost}`);
    await expect(page.locator('#listing-contact')).toContainText(warning, { timeout: 15_000 });
    await fits(page);
    await page.locator('#listing-contact').screenshot({ path: testInfo.outputPath('contact.png') });
    await page.goto(`/messages/${conversation}`);
    await expect(page.locator('.chat-page .pay-warning')).toContainText(warning, { timeout: 15_000 });
    // The note takes its room from the messages, never from the place to write.
    const composer = page.locator('.chat-composer');
    const withNote = await composer.boundingBox();
    await page.locator('.chat-page .pay-warning').evaluate(note => { note.style.display = 'none'; });
    expect(await composer.boundingBox()).toEqual(withNote);
    await page.locator('.chat-page .pay-warning').evaluate(note => { note.style.display = ''; });
    await expect(page.locator('#chat-message')).toBeInViewport({ ratio: 1 });
    await fits(page);
    await page.screenshot({ path: testInfo.outputPath('chat.png') });

    const other = await guest.newPage();
    await other.goto(`/pets/${found}`);
    await expect(other.locator('#listing-contact')).toContainText(warning, { timeout: 15_000 });
    await other.goto(`/pets/${lost}`);
    await expect(other.locator('#pet-contact-heading')).toBeVisible({ timeout: 15_000 });
    await expect(other.getByText(warning)).toHaveCount(0);
  } finally { await guest.close(); await remove([owner.id, visitor.id]); }
});

test('feedback can carry an address, and the administrator can answer it', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const admin = createAdminClient();
  const reader = await account();
  const message = `Хариу хүссэн санал ${randomUUID()}`;
  try {
    await page.goto('/privacy');
    await page.locator('.legal-footer').getByRole('button', { name: 'Санал хүсэлт', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#feedback-message').fill(message);
    const contact = dialog.getByLabel('Имэйл эсвэл утас (заавал биш)');
    await contact.fill('буруу хаяг');
    await dialog.getByRole('button', { name: 'Илгээх', exact: true }).click();
    await expect(contact).toBeFocused();
    await expect(dialog.getByRole('alert')).toHaveText('Имэйл эсвэл 8 оронтой утасны дугаар бичнэ үү.');
    await contact.fill('reply@example.com');
    await fits(page);
    await page.screenshot({ path: testInfo.outputPath('feedback.png') });
    await dialog.getByRole('button', { name: 'Илгээх', exact: true }).click();
    await expect(page.getByText('Таны үлдээсэн хаягаар хариу бичнэ.')).toBeVisible({ timeout: 15_000 });

    await admin.from('admins').insert({ user_id: reader.id });
    await signIn(page, reader.session);
    await page.goto('/admin');
    await page.getByRole('tab', { name: 'Санал хүсэлт' }).click({ timeout: 15_000 });
    const item = page.locator('.feedback-list li').filter({ hasText: message });
    await expect(item.getByRole('link')).toHaveAttribute('href', 'mailto:reply@example.com', { timeout: 15_000 });
  } finally {
    await discardFeedback(reader, message);
    await admin.from('admins').delete().eq('user_id', reader.id);
    await remove([reader.id]);
  }
});
