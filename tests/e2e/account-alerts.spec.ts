import { test, expect } from './fixtures';
import type { BrowserContext, Page } from '@playwright/test';
import type { Session } from '@supabase/supabase-js';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

type Account = { id: string; session: Session };
// Not a real browser key, so the worker fails before it could contact a push provider.
const keys = { p256dh: 'local-public-key', auth: 'local-browser-proof' };

test.beforeEach(async ({ baseURL }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const target = new URL(baseURL ?? 'http://localhost:3000');
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname)
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('Alert tests require a local app and database');
});

async function withAccounts(run: (owner: Account, visitor: Account, conversationId: string) => Promise<void>) {
  const admin = createAdminClient();
  const accounts: Account[] = [];
  const petId = randomUUID(), conversationId = randomUUID();
  try {
    for (let index = 0; index < 2; index++) {
      const email = `alerts-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (created.error || !created.data.user) throw new Error('Alert fixture account failed');
      accounts.push({ id: created.data.user.id, session: null as never });
      const signed = await createPublicClient().auth.signInWithPassword({ email, password });
      if (signed.error || !signed.data.session) throw new Error('Alert fixture login failed');
      accounts[index].session = signed.data.session;
    }
    const [owner, visitor] = accounts;
    const pet = await admin.from('pets').insert({ id: petId, created_by: owner.id, status: 'lost', type: 'Муур', name: 'Alert fixture', color: 'Бор', district: 'Баянзүрх', place: 'Туршилт', phone: '88776644', phone_hidden: true });
    if (pet.error) throw pet.error;
    const conversation = await admin.from('conversations').insert({ id: conversationId, pet_id: petId, initiator_id: visitor.id, owner_id: owner.id });
    if (conversation.error) throw conversation.error;
    await run(owner, visitor, conversationId);
  } finally {
    const ids = accounts.map(account => account.id);
    const notes = await admin.from('notifications').select('id').in('user_id', ids);
    await admin.from('pets').delete().eq('id', petId);
    for (const id of ids) {
      const removed = await admin.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
    }
    await admin.from('background_jobs').delete().in('dedupe_key', [...ids.map(id => `avatar:${id}`), ...(notes.data ?? []).map(note => `account-push:${note.id}`)]);
  }
}

async function signIn(page: Page, account: Account) {
  // Only once per tab: signing out in the test must stay signed out.
  await page.addInitScript(auth => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-analytics-consent', 'declined');
    if (sessionStorage.getItem('alert-fixture')) return;
    sessionStorage.setItem('alert-fixture', '1');
    localStorage.setItem('sb-127-auth-token', JSON.stringify(auth));
  }, account.session);
}

async function fakePushDevice(page: Page, endpoint: string) {
  await page.addInitScript(({ endpoint, keys }) => {
    const subscription = { toJSON: () => ({ endpoint, keys }) };
    const registration = { pushManager: { getSubscription: async () => subscription, subscribe: async () => subscription } };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {
      getRegistration: async () => registration, register: async () => registration, ready: Promise.resolve(registration),
    } });
    Object.defineProperty(window, 'PushManager', { configurable: true, value: class {} });
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted', requestPermission: async () => 'granted' } });
  }, { endpoint, keys });
}

test('an owner turns alerts on, a chat message wakes the push worker, and signing out turns them off', async ({ page, browser, baseURL, request, isMobile }, testInfo) => {
  test.setTimeout(90_000);
  const admin = createAdminClient();
  const endpoint = `https://fcm.googleapis.com/fcm/send/mur-alerts-${randomUUID()}`;
  const saved = async () => (await admin.from('push_subscriptions').select('user_id,alerts_user_id,district').eq('endpoint', endpoint).maybeSingle()).data;
  let visitorContext: BrowserContext | undefined;
  try {
    await withAccounts(async (owner, visitor, conversationId) => {
      await signIn(page, owner);
      await fakePushDevice(page, endpoint);
      await page.goto('/notifications');
      const panel = page.locator('.device-alerts');
      await panel.getByRole('button', { name: /^Мэдэгдлийг .+ авах$/ }).click();
      await expect(panel.getByRole('status')).toContainText('Асаалттай');
      expect(await saved()).toEqual({ user_id: null, alerts_user_id: owner.id, district: null });
      await page.screenshot({ path: testInfo.outputPath('alerts-on.png') });

      // Knowing the browser secrets is not enough to read or change another account's choice.
      const asVisitor = { Authorization: `Bearer ${visitor.session.access_token}` };
      const status = await request.post('/api/push-subscriptions/status', { data: { endpoint, keys }, headers: asVisitor });
      expect(await status.json()).toEqual({ subscribed: false, vaccine: false, alerts: false });
      for (const enabled of [true, false]) {
        const response = await request.post('/api/push-subscriptions/alerts', { data: { endpoint, keys, enabled }, headers: asVisitor });
        expect(response.status()).toBe(403);
      }
      expect((await request.post('/api/push-subscriptions/alerts', { data: { endpoint, keys, enabled: false } })).status()).toBe(401);
      expect((await request.post('/api/messages/notify')).status()).toBe(401);
      expect((await saved())?.alerts_user_id).toBe(owner.id);

      visitorContext = await browser.newContext({ baseURL });
      const visitorPage = await visitorContext.newPage();
      await signIn(visitorPage, visitor);
      await visitorPage.goto(`/messages/${conversationId}`);
      const woke = visitorPage.waitForResponse(response => new URL(response.url()).pathname === '/api/messages/notify');
      await visitorPage.getByLabel('Шинэ зурвас').fill('Таны муурыг харлаа');
      await visitorPage.getByLabel('Шинэ зурвас').press('Enter');
      expect((await woke).status()).toBe(202);
      const note = await admin.from('notifications').select('id').eq('user_id', owner.id).eq('type', 'message').single();
      if (note.error) throw note.error;
      await expect.poll(async () => (await admin.from('background_jobs').select('attempts').eq('dedupe_key', `account-push:${note.data.id}`).single()).data?.attempts, { timeout: 15_000 }).toBeGreaterThan(0);

      await panel.getByRole('button', { name: 'Унтраах' }).click();
      await expect(panel.getByRole('button', { name: /^Мэдэгдлийг .+ авах$/ })).toBeVisible();
      expect(await saved()).toBeNull();

      // A district alert on the same device outlives the account choice.
      await panel.getByRole('button', { name: /^Мэдэгдлийг .+ авах$/ }).click();
      await expect(panel.getByRole('status')).toBeVisible();
      await admin.from('push_subscriptions').update({ district: 'Баянзүрх' }).eq('endpoint', endpoint);
      if (isMobile) await page.getByRole('button', { name: 'Цэсийг нээх' }).click();
      else await page.getByRole('button', { name: 'Хэрэглэгчийн цэс' }).click();
      await page.getByRole(isMobile ? 'button' : 'menuitem', { name: /Гарах/ }).click();
      await expect.poll(async () => (await saved())?.alerts_user_id).toBeNull();
      expect((await saved())?.district).toBe('Баянзүрх');
    });
  } finally {
    await visitorContext?.close();
    await admin.from('push_subscriptions').delete().eq('endpoint', endpoint);
  }
});

test('an iPhone browser is told to add МӨР to the home screen first', async ({ browser, baseURL }, testInfo) => {
  await withAccounts(async owner => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
    try {
      const page = await context.newPage();
      await signIn(page, owner);
      await page.addInitScript(() => { localStorage.setItem('mur-install-dismissed', '1'); Reflect.deleteProperty(window, 'PushManager'); });
      await page.goto('/notifications');
      const panel = page.locator('.device-alerts');
      await expect(panel).toContainText('Add to Home Screen');
      await expect(panel.getByRole('button')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath('alerts-iphone.png') });
    } finally { await context.close(); }
  });
});

test('the service worker shows an alert but not for the chat already being read', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://localhost:3000').origin;
  await context.grantPermissions(['notifications'], { origin });
  await page.goto('/privacy');
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>(done => cdp.on('ServiceWorker.workerRegistrationUpdated', event => {
    const match = event.registrations.find(item => item.scopeURL.startsWith(origin));
    if (match) done(match.registrationId);
  }));
  await cdp.send('ServiceWorker.enable');
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
  const registrationId = await registered;
  const deliver = (data: object) => cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: JSON.stringify(data) });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(item => ({ title: item.title, tag: item.tag, url: item.data.url })));

  // GitHub's headless browser ignores the granted permission, so it cannot show any alert; tests/unit/serviceWorker.test.ts covers the rules there.
  const listsAlerts = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (Notification.permission !== 'granted') return false;
    await registration.showNotification('probe', { tag: 'probe' });
    for (let i = 0; i < 20; i++) {
      const [probe] = await registration.getNotifications({ tag: 'probe' });
      if (probe) { probe.close(); return true; }
      await new Promise(done => setTimeout(done, 100));
    }
    return false;
  });
  test.skip(!listsAlerts, 'This browser cannot show notifications');
  await expect.poll(shown).toEqual([]);

  await page.bringToFront();
  // One at a time: the browser can lose track of alerts shown in the same instant.
  await deliver({ title: 'Таны амьтныг харсан мэдээлэл ирлээ', body: 'b', url: '/privacy', tag: 'sighting:one' });
  await expect.poll(shown).toEqual([{ title: 'Таны амьтныг харсан мэдээлэл ирлээ', tag: 'sighting:one', url: '/privacy' }]);
  await deliver({ title: 'Шинэ мессеж ирлээ', body: 'b', url: '/messages/other', tag: 'message:/messages/other' });
  await expect.poll(async () => (await shown()).map(item => item.tag).sort()).toEqual(['message:/messages/other', 'sighting:one']);
  await deliver({ title: 'Шинэ мессеж ирлээ', body: 'b', url: '/privacy', tag: 'message:/privacy' });
  await page.waitForTimeout(700);
  expect((await shown()).map(item => item.tag)).not.toContain('message:/privacy');
});
