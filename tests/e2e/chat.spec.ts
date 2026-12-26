import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import type { Session } from '@supabase/supabase-js';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

type Account = { id: string; session: Session };
type Chat = { owner: Account; visitor: Account; petId: string; conversationId: string };

test.beforeEach(async ({ baseURL }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const target = new URL(baseURL ?? 'http://localhost:3000');
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname)
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('Chat tests require a local app and database');
});

/** Each test owns two disposable accounts and one listing, removed afterwards. */
async function withChat(run: (chat: Chat) => Promise<void>) {
  const admin = createAdminClient();
  const accounts: Account[] = [];
  const petId = randomUUID(), conversationId = randomUUID();
  try {
    for (let index = 0; index < 2; index++) {
      const email = `chat-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (created.error || !created.data.user) throw new Error('Chat fixture account failed');
      const id = created.data.user.id;
      accounts.push({ id, session: null as never });
      const signed = await createPublicClient().auth.signInWithPassword({ email, password });
      if (signed.error || !signed.data.session) throw new Error('Chat fixture login failed');
      accounts[index].session = signed.data.session;
    }
    const [owner, visitor] = accounts;
    const pet = await admin.from('pets').insert({ id: petId, created_by: owner.id, status: 'lost', type: 'Муур', name: 'Chat fixture', color: 'Бор', district: 'Баянзүрх', place: 'Туршилт', phone: '88776655', phone_hidden: true });
    if (pet.error) throw pet.error;
    const conversation = await admin.from('conversations').insert({ id: conversationId, pet_id: petId, initiator_id: visitor.id, owner_id: owner.id });
    if (conversation.error) throw conversation.error;
    await run({ owner, visitor, petId, conversationId });
  } finally {
    // The open page may still be marking messages read, which can deadlock with this delete.
    let deleted = await admin.from('pets').delete().eq('id', petId);
    for (let retry = 0; deleted.error?.code === '40P01' && retry < 3; retry++) {
      deleted = await admin.from('pets').delete().eq('id', petId);
    }
    if (deleted.error) throw deleted.error;
    for (const { id } of accounts) {
      const removed = await admin.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
      await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
    }
  }
}

async function signIn(page: Page, account: Account) {
  await page.addInitScript(auth => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('sb-127-auth-token', JSON.stringify(auth));
  }, account.session);
}

async function post(conversationId: string, senderId: string, content: string) {
  const { error } = await createAdminClient().from('messages').insert({ conversation_id: conversationId, sender_id: senderId, content });
  if (error) throw error;
}

const composer = (page: Page) => page.getByLabel('Шинэ зурвас');
const bubble = (page: Page, text: string) => page.locator('.bubble p').getByText(text, { exact: true });
const isMessages = (url: URL) => url.pathname === '/rest/v1/messages';

test('a visitor and an owner chat from the listing in both directions', async ({ page, browser, baseURL, isMobile }) => {
  test.setTimeout(90_000);
  await withChat(async ({ owner, visitor, petId, conversationId }) => {
    const context = await browser.newContext({ baseURL });
    try {
      await signIn(page, visitor);
      await page.goto(`/pets/${petId}`);
      expect(await page.content()).not.toContain('88776655');
      await page.locator('#listing-contact .chat-btn').click();
      await expect(page).toHaveURL(new RegExp(`/messages/${conversationId}$`));
      // A touch keyboard has no Shift + Enter, so the hint is for computers only.
      await expect(page.locator('#chat-input-hint')).toBeVisible({ visible: !isMobile });
      await composer(page).fill('Таны муурыг харлаа');
      await composer(page).press('Enter');
      await expect(bubble(page, 'Таны муурыг харлаа')).toHaveCount(1);

      const ownerPage = await context.newPage();
      await signIn(ownerPage, owner);
      await ownerPage.goto('/notifications');
      await expect(ownerPage.getByText('Шинэ мессеж ирлээ').first()).toBeVisible();
      await ownerPage.goto('/messages');
      await expect(ownerPage.locator('.messages-heading p')).toHaveText('1 уншаагүй зурвас');
      await ownerPage.locator(`a[href="/messages/${conversationId}"]`).first().click();
      await expect(bubble(ownerPage, 'Таны муурыг харлаа')).toHaveCount(1);
      await composer(ownerPage).fill('Баярлалаа, хаана байсан бэ?');
      await composer(ownerPage).press('Enter');
      await expect(bubble(page, 'Баярлалаа, хаана байсан бэ?')).toHaveCount(1, { timeout: 20_000 });
      await composer(page).fill('Паркийн хажууд');
      await composer(page).press('Enter');
      await expect(bubble(ownerPage, 'Паркийн хажууд')).toHaveCount(1, { timeout: 20_000 });
    } finally { await context.close(); }
  });
});

test('a message that arrives while the thread is opening still appears', async ({ page }) => {
  await withChat(async ({ owner, visitor, conversationId }) => {
    await signIn(page, visitor);
    let raced = false;
    await page.route(isMessages, async route => {
      if (raced || route.request().method() !== 'GET') return route.fallback();
      raced = true;
      const response = await route.fetch();
      await post(conversationId, owner.id, 'Нээх үед ирсэн');
      await route.fulfill({ response });
    });
    await page.goto(`/messages/${conversationId}`);
    await expect(composer(page)).toBeVisible();
    await expect(bubble(page, 'Нээх үед ирсэн')).toHaveCount(1, { timeout: 15_000 });
  });
});

test('an open thread shows a message that live delivery never announced', async ({ page }) => {
  await withChat(async ({ owner, visitor, conversationId }) => {
    await signIn(page, visitor);
    // The connection looks open, but nothing ever comes through it.
    await page.routeWebSocket(/\/realtime\/v1\//, () => {});
    await page.goto(`/messages/${conversationId}`);
    await expect(composer(page)).toBeVisible();
    await post(conversationId, owner.id, 'Чимээгүй алдагдсан');
    await expect(bubble(page, 'Чимээгүй алдагдсан')).toHaveCount(1, { timeout: 20_000 });
  });
});

test('messages sent during a dropped connection appear after it returns', async ({ page }) => {
  test.setTimeout(60_000);
  // Without the regular check, only the reconnect itself can bring the message.
  await page.addInitScript(() => {
    const start = window.setInterval.bind(window);
    window.setInterval = ((run: TimerHandler, ms?: number) => ms === 15_000 ? 0 : start(run, ms)) as typeof window.setInterval;
  });
  await withChat(async ({ owner, visitor, conversationId }) => {
    await signIn(page, visitor);
    let offline = false;
    const sockets: { close: () => Promise<void> }[] = [];
    await page.routeWebSocket(/\/realtime\/v1\//, socket => {
      if (offline) { void socket.close(); return; }
      socket.connectToServer();
      sockets.push(socket);
    });
    await page.goto(`/messages/${conversationId}`);
    await expect(composer(page)).toBeVisible();
    // Prove live delivery works first, so the later miss is caused by the drop.
    await expect(async () => {
      const probe = `Шууд ${randomUUID()}`;
      await post(conversationId, owner.id, probe);
      await expect(bubble(page, probe)).toHaveCount(1, { timeout: 3000 });
    }).toPass({ timeout: 25_000 });
    offline = true;
    await Promise.all(sockets.map(socket => socket.close()));
    await post(conversationId, owner.id, 'Тасарсан үед ирсэн');
    offline = false;
    await expect(bubble(page, 'Тасарсан үед ирсэн')).toHaveCount(1, { timeout: 25_000 });
  });
});

test('retrying after a lost response stores one message', async ({ page }) => {
  await withChat(async ({ visitor, conversationId }) => {
    await signIn(page, visitor);
    // Isolate the retry from live delivery, which may be down at the same time.
    await page.routeWebSocket(/\/realtime\/v1\//, socket => { void socket.close(); });
    let lost = false;
    await page.route(isMessages, async route => {
      if (lost || route.request().method() !== 'POST') return route.fallback();
      lost = true;
      expect((await route.fetch()).status()).toBe(201);
      await route.abort('connectionreset');
    });
    await page.goto(`/messages/${conversationId}`);
    await composer(page).fill('Нэг удаа хадгалагдана');
    await composer(page).press('Enter');
    await page.getByRole('button', { name: 'Дахин илгээх' }).click();
    await expect(bubble(page, 'Нэг удаа хадгалагдана')).toHaveCount(1);
    await expect(composer(page)).toHaveValue('');
    const { data, error } = await createAdminClient().from('messages').select('id').eq('conversation_id', conversationId);
    if (error) throw error;
    expect(data).toHaveLength(1);
  });
});

test('a long thread opens on the newest messages and pages back', async ({ page }) => {
  // Keep this small: bulk inserts delay live delivery for tests running beside it.
  const total = 130;
  await withChat(async ({ owner, visitor, conversationId }) => {
    const admin = createAdminClient();
    const start = Date.now() - 86_400_000;
    const rows = Array.from({ length: total }, (_, index) => ({
      conversation_id: conversationId, sender_id: index % 2 ? owner.id : visitor.id,
      content: `Мөр ${index}`, created_at: new Date(start + index * 1000).toISOString(),
    }));
    const { error } = await admin.from('messages').insert(rows);
    if (error) throw error;
    await signIn(page, visitor);
    await page.goto(`/messages/${conversationId}`);
    await expect(composer(page)).toBeVisible();
    await expect(bubble(page, `Мөр ${total - 1}`)).toBeInViewport();
    const before = await page.locator('.bubble').count();
    expect(before).toBeLessThanOrEqual(100);
    await page.getByRole('button', { name: 'Өмнөх зурвасуудыг харах' }).click();
    await expect(bubble(page, `Мөр ${total - before - 1}`)).toHaveCount(1);
    // The reader keeps their place instead of jumping to either end.
    await expect(bubble(page, `Мөр ${total - before}`)).toBeInViewport();
    await expect(bubble(page, `Мөр ${total - 1}`)).toHaveCount(1);
  });
});

test('a blocked sender is told why the message was refused', async ({ page }) => {
  await withChat(async ({ owner, visitor, conversationId }) => {
    const { error } = await createAdminClient().from('user_blocks').insert({ blocker_id: owner.id, blocked_id: visitor.id });
    if (error) throw error;
    await signIn(page, visitor);
    await page.goto(`/messages/${conversationId}`);
    await composer(page).fill('Сайн байна уу');
    await composer(page).press('Enter');
    await expect(page.locator('.send-error')).toContainText('харилцах тохиргооноос');
    await expect(composer(page)).toHaveValue('Сайн байна уу');
  });
});
