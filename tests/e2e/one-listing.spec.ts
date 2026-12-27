import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { Page } from '@playwright/test';
import type { Session } from '@supabase/supabase-js';
import qrcode from 'qrcode-generator';
import sharp from 'sharp';
import { runBackgroundJobs } from '../../lib/backgroundJobs';
import { fingerprintStoredCover } from '../../lib/serverCoverPhotoFingerprint';
import { GUEST_SIGHTING_PHOTO_BUCKET } from '../../lib/sightingPhoto';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';
import { test, expect } from './fixtures';

type Account = { id: string; session: Session };
const PHONE = /99\s?00\s?11\s?22/;

test.beforeEach(({ baseURL }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const site = new URL(baseURL ?? 'http://localhost:3000');
  if (site.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(site.hostname)
    || process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('The one-listing test requires a local app and database');
});

async function removePetPhotos(admin: ReturnType<typeof createAdminClient>, folder: string) {
  const entries = await admin.storage.from('pet-photos').list(folder);
  if (entries.error) throw entries.error;
  // Folders have no id.
  for (const entry of entries.data) if (!entry.id) await removePetPhotos(admin, `${folder}/${entry.name}`);
  const files = entries.data.filter(entry => entry.id).map(entry => `${folder}/${entry.name}`);
  if (files.length) {
    const removed = await admin.storage.from('pet-photos').remove(files);
    if (removed.error) throw removed.error;
  }
}

/** Two disposable accounts. Everything they own is removed afterwards. */
async function withAccounts(run: (owner: Account, finder: Account) => Promise<void>) {
  const admin = createAdminClient();
  const accounts: Account[] = [];
  try {
    for (let index = 0; index < 2; index++) {
      const email = `one-listing-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (created.error || !created.data.user) throw new Error('Could not create a one-listing account');
      accounts.push({ id: created.data.user.id, session: null as never });
      const signed = await createPublicClient().auth.signInWithPassword({ email, password });
      if (signed.error || !signed.data.session) throw new Error('Could not sign in to a one-listing account');
      accounts[index].session = signed.data.session;
    }
    await run(accounts[0], accounts[1]);
  } finally {
    for (const { id } of accounts) {
      const pets = await admin.from('pets').select('id').eq('created_by', id);
      if (pets.error) throw pets.error;
      for (const pet of pets.data) {
        const reports = await admin.from('guest_sightings').select('photo_path').eq('pet_id', pet.id);
        const photos = (reports.data ?? []).flatMap(report => report.photo_path ?? []);
        if (photos.length) await admin.storage.from(GUEST_SIGHTING_PHOTO_BUCKET).remove(photos);
        // An open chat may still be marking messages read, which can deadlock with this delete.
        let deleted = await admin.from('pets').delete().eq('id', pet.id);
        for (let retry = 0; deleted.error?.code === '40P01' && retry < 3; retry++) deleted = await admin.from('pets').delete().eq('id', pet.id);
        if (deleted.error) throw deleted.error;
        await admin.from('background_jobs').delete().eq('payload->>petId', pet.id);
      }
      await removePetPhotos(admin, id);
      const removed = await admin.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
      await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
    }
  }
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('mur-lang', 'mn');
    localStorage.setItem('mur-onboarding-v2-seen', '1');
    localStorage.setItem('mur-analytics-consent', 'declined');
  });
}

async function signIn(page: Page, account: Account) {
  await page.addInitScript(session => localStorage.setItem('sb-127-auth-token', JSON.stringify(session)), account.session);
}

/** Everything the page receives as text. A reply cut off by a navigation may never finish, so waiting is limited. */
function collectReplies(page: Page) {
  const replies: Promise<string>[] = [];
  page.on('response', response => {
    if (/json|html|x-component/.test(response.headers()['content-type'] ?? '')) replies.push(response.text().catch(() => ''));
  });
  return () => Promise.all(replies.map(reply => Promise.race([
    reply, new Promise<string>(done => setTimeout(() => done(''), 5000)),
  ])));
}

/** Stands in for Cloudflare's script. The server side of this is tests/support/siteverify.mjs. */
async function passGuestCheck(page: Page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js**', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.turnstile={render(_,o){setTimeout(()=>o.callback(o.action==="guest_sighting"?"one-listing-test-token":"wrong"));return "1"},remove(){}}',
  }));
}

const next = (page: Page) => page.getByRole('button', { name: 'Дараах', exact: true }).click();
const card = (page: Page, petId: string) => page.locator(`.listing-card-link[href*="/pets/${petId}"]`);
const bubble = (page: Page, text: string) => page.locator('.bubble p').getByText(text, { exact: true });

async function send(page: Page, text: string) {
  await page.getByLabel('Шинэ зурвас').fill(text);
  await page.getByLabel('Шинэ зурвас').press('Enter');
  await expect(bubble(page, text)).toHaveCount(1);
}

test('one lost listing goes from the form to a chat and is closed by its owner', async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  await withAccounts(async (owner, finder) => {
    const admin = createAdminClient();
    const token = randomUUID().slice(0, 8);
    const color = `Цээж цагаан ${token}`;
    const search = `/listings?q=${token}`;
    const publishIds: string[] = [];
    const finderContext = await browser.newContext({ baseURL });
    try {
      await prepare(page);
      await signIn(page, owner);
      // Denied once per page load, then allowed.
      await page.addInitScript(() => {
        let denied = false;
        Object.defineProperty(navigator, 'geolocation', { value: {
          getCurrentPosition(ok: PositionCallback, fail: PositionErrorCallback) {
            if (!denied) { denied = true; fail({ code: 1 } as GeolocationPositionError); return; }
            ok({ coords: { latitude: 47.92, longitude: 106.965 } } as GeolocationPosition);
          },
        } });
      });
      await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
        contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
        body: 'export const env={};export async function pipeline(){return async (_,labels)=>[{label:labels[0],score:1}]}',
      }));
      // Photo matching loads a large model and is not part of this path.
      await page.route('**/api/pets/*/image-processing', route => route.fulfill({ status: 202, json: {} }));
      // The server stores the first attempt, but its reply never arrives.
      await page.route('**/rest/v1/rpc/publish_pet_report', async route => {
        publishIds.push(route.request().postDataJSON().target_id);
        if (publishIds.length > 1) return route.continue();
        expect((await route.fetch()).ok()).toBeTruthy();
        await route.abort('connectionreset');
      });

      await test.step('the owner fills the form without location access', async () => {
        await page.goto('/report-lost');
        await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
        await page.locator('#photo-input').setInputFiles({
          name: 'pet.jpg', mimeType: 'image/jpeg',
          buffer: await sharp({ create: { width: 320, height: 240, channels: 3, background: '#8b5a2b' } }).jpeg().toBuffer(),
        });
        await expect(page.locator('.selected-photo img')).toHaveCount(1);
        await page.getByRole('radio', { name: 'Нохой' }).check();
        await page.locator('#pet-color').fill(color);
        await next(page);
        await page.locator('.locate-btn').click();
        await expect(page.getByText(/Байршлын зөвшөөрөл олгогдоогүй/)).toBeVisible();
        await page.locator('#pet-district').selectOption({ label: 'Хан-Уул' });
        await page.locator('#pet-place').fill('Туршилтын талбай');
      });

      await test.step('a chosen district changes only when the owner accepts the suggestion', async () => {
        await page.locator('.locate-btn').click();
        await expect(page.locator('.coordinates')).toContainText('47.9200, 106.9650');
        await expect(page.locator('#pet-district')).toHaveValue('Хан-Уул');
        await page.getByRole('button', { name: 'Саналыг сонгох', exact: true }).click();
        await expect(page.locator('#pet-district')).toHaveValue('Баянзүрх');
        await next(page);
      });

      await test.step('retrying after a lost reply leaves one listing', async () => {
        await page.locator('#pet-phone').fill('99001122');
        await page.locator('#pet-phone-hidden').check();
        await page.locator('.form-submit').click();
        await expect(page.locator('.submit-error')).toContainText('баталгаажуулж чадсангүй');
        await page.reload();
        await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
        await expect(page.locator('#pet-phone-hidden')).toBeChecked();
        await page.locator('.form-submit').click();
        await expect(page.locator('#report-success-title')).toBeVisible();
        expect(publishIds).toHaveLength(2);
        expect(publishIds[1]).toBe(publishIds[0]);
      });

      const petId = publishIds[0];
      await expect(page.locator('.view-post')).toHaveAttribute('href', `/pets/${petId}`);
      const rows = await admin.from('pets')
        .select('id,status,color,district,place,lat,lng,phone,phone_hidden,resolved').eq('created_by', owner.id);
      expect(rows.error).toBeNull();
      expect(rows.data).toEqual([{
        id: petId, status: 'lost', color, district: 'Баянзүрх', place: 'Туршилтын талбай',
        lat: 47.92, lng: 106.965, phone: '', phone_hidden: true, resolved: false,
      }]);
      const files = await admin.storage.from('pet-photos').list(`${owner.id}/lost`);
      expect(files.data).toHaveLength(1);

      const finderPage = await finderContext.newPage();
      await prepare(finderPage);
      const finderReplies = collectReplies(finderPage);

      await test.step('a signed-out visitor finds the listing and its photo', async () => {
        await finderPage.goto(search);
        await expect(card(finderPage, petId)).toHaveCount(1);
        await finderPage.goto(`/pets/${petId}`);
        await expect(finderPage.locator('.detail-status')).toHaveAttribute('data-state', 'lost');
        await expect(finderPage.getByText('Туршилтын талбай').first()).toBeVisible();
        await expect.poll(() => finderPage.locator('.detail-media img').first()
          .evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      });

      await test.step('another account and the owner chat about it', async () => {
        await signIn(finderPage, finder);
        await finderPage.reload();
        await finderPage.locator('#listing-contact .chat-btn').click();
        await expect(finderPage).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
        await send(finderPage, 'Таны амьтныг харлаа');
        await page.goto('/notifications');
        await expect(page.getByText('Шинэ мессеж ирлээ').first()).toBeVisible({ timeout: 20_000 });
        await page.goto(new URL(finderPage.url()).pathname);
        await expect(bubble(page, 'Таны амьтныг харлаа')).toHaveCount(1);
        await send(page, 'Баярлалаа, одоо очлоо');
        await expect(bubble(finderPage, 'Баярлалаа, одоо очлоо')).toHaveCount(1, { timeout: 20_000 });
      });

      await test.step('the owner still has the hidden phone and closes the listing', async () => {
        await page.goto(`/pets/${petId}`);
        const poster = page.getByRole('button', { name: /постер/i });
        const share = page.getByRole('button', { name: 'Хуваалцах', exact: true });
        await share.click();
        await expect(poster).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Засах', exact: true }).click();
        await expect(page.locator('input[type="checkbox"][id$="-hidden"]')).toBeChecked();
        await page.locator('input[type="checkbox"][id$="-hidden"]').uncheck();
        await expect(page.locator('input[name="phone"]')).toHaveValue(PHONE);
        await page.getByRole('button', { name: 'Цуцлах', exact: true }).click();
        page.once('dialog', dialog => dialog.accept());
        await page.getByRole('button', { name: 'Амьтан олдлоо', exact: true }).click();
        await expect(page.locator('.detail-status')).toHaveAttribute('data-state', 'resolved');
        await share.click();
        await expect(page.getByRole('button', { name: 'Холбоос хуулах', exact: true })).toBeVisible();
        await expect(poster).toHaveCount(0);
        await page.keyboard.press('Escape');
      });

      await test.step('the finder sees it closed and can still read the chat', async () => {
        const thread = finderPage.url();
        await finderPage.goto(`/pets/${petId}`);
        await expect(finderPage.locator('.detail-status')).toHaveAttribute('data-state', 'resolved');
        await expect(finderPage.locator('[aria-controls="sighting-form"]')).toHaveCount(0);
        await finderPage.goto(search);
        await expect(finderPage.getByText(/олдсонгүй/).first()).toBeVisible();
        await expect(card(finderPage, petId)).toHaveCount(0);
        await finderPage.goto(thread);
        await expect(bubble(finderPage, 'Баярлалаа, одоо очлоо')).toHaveCount(1);
      });

      const replies = await finderReplies();
      expect(replies.some(reply => reply.includes(petId))).toBe(true);
      expect(replies.filter(reply => PHONE.test(reply))).toEqual([]);
      const final = await admin.from('pets').select('id,resolved,phone,phone_hidden').eq('created_by', owner.id);
      expect(final.data).toEqual([{ id: petId, resolved: true, phone: '', phone_hidden: true }]);
    } finally { await finderContext.close(); }
  });
});

/** Random blocks, so listings from parallel tests never look alike. */
async function petPhoto() {
  const pixels = Buffer.from(Array.from({ length: 8 * 6 * 3 }, () => Math.floor(Math.random() * 256)));
  return sharp(pixels, { raw: { width: 8, height: 6, channels: 3 } }).resize(640, 480, { kernel: 'cubic' }).jpeg({ quality: 92 }).toBuffer();
}

/** Compare the QR in a saved poster with the QR of the expected link, module by module. */
async function expectPosterQr(file: string, link: string) {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const count = qr.getModuleCount();
  const dark = (x: number, y: number) => data[(y * info.width + x) * info.channels] < 128;
  // The code is the only dark drawing inside the white box at the lower right, x 744 to 1032 of 1080.
  const scale = info.width / 1080;
  const [x0, x1] = [Math.round(752 * scale), Math.round(1024 * scale)];
  const white = (y: number) => data[(y * info.width + x0) * info.channels] > 250;
  let bottom = info.height - 1;
  while (bottom > 0 && !white(bottom)) bottom--;
  let top = bottom;
  while (top > 0 && white(top)) top--;
  expect(bottom - top).toBeGreaterThan(200 * scale);
  let [left, right, first, last] = [x1, x0, bottom, top];
  for (let y = top + 1; y < bottom; y++) for (let x = x0; x < x1; x++) if (dark(x, y)) {
    left = Math.min(left, x); right = Math.max(right, x); first = Math.min(first, y); last = Math.max(last, y);
  }
  const step = (right - left + 1) / count;
  expect(last - first).toBe(right - left);
  expect(Number.isInteger(step)).toBe(true);
  let wrong = 0;
  for (let row = 0; row < count; row++) for (let column = 0; column < count; column++) {
    if (dark(Math.floor(left + (column + .5) * step), Math.floor(first + (row + .5) * step)) !== qr.isDark(row, column)) wrong++;
  }
  expect(wrong).toBe(0);
}

test('a saved pet becomes a listing that is found by photo, shared by QR and answered by a guest', async ({ page, browser, baseURL }, testInfo) => {
  test.setTimeout(150_000);
  // The server answers 503 until it is started with the Turnstile stand-in, see docs/TESTING.md.
  const guestForm = await page.request.post('/api/sightings/guest');
  test.skip(guestForm.status() === 503 && !process.env.CI, 'Start the local server with tests/support/siteverify.mjs');
  expect(guestForm.status()).toBe(400);

  await withAccounts(async owner => {
    const admin = createAdminClient();
    const token = randomUUID().slice(0, 8);
    const photo = await petPhoto();
    const privateNote = `Дэлгүүрийн ард харсан ${token}`, privatePlace = `Нууц хаяг ${token}`;
    const visitorContext = await browser.newContext({ baseURL });
    try {
      await prepare(page);
      await signIn(page, owner);
      await page.route('**/api/pets/*/image-processing', route => route.fulfill({ status: 202, json: {} }));
      await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
        contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
        body: 'export const env={};export async function pipeline(){return async (_,labels)=>[{label:labels[0],score:1}]}',
      }));

      await test.step('the owner starts from a saved pet and the draft survives a reload', async () => {
        await page.goto('/my-pets');
        const form = page.locator('#add-pet-section .registration-form');
        await form.getByLabel('Амьтны нэр *', { exact: true }).fill(`Туршилт ${token}`);
        await form.getByLabel('Онцгой шинж тэмдэг', { exact: true }).fill(`Зүүн чих сэтэрхий ${token}`);
        await form.getByLabel('Зураг', { exact: true }).setInputFiles({ name: 'pet.jpg', mimeType: 'image/jpeg', buffer: photo });
        await expect(form.locator('img')).toBeVisible();
        await form.getByRole('button', { name: '+ Нэмэх', exact: true }).click();
        await page.locator('.pet-card').getByRole('link', { name: 'Алдсан зар үүсгэх', exact: true }).click();
        await page.getByRole('button', { name: `Туршилт ${token} — Мэдээллийг ашиглах`, exact: true }).click();
        await expect(page.locator('.selected-photo img')).toHaveCount(1);
        await expect(page.locator('#pet-color')).toHaveValue(`Зүүн чих сэтэрхий ${token}`);
        await next(page);
        await page.locator('#pet-district').selectOption({ label: 'Баянзүрх' });
        await page.locator('#pet-place').fill('Туршилтын талбай');
        await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
        await page.reload();
        await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
        await expect(page.locator('#pet-place')).toHaveValue('Туршилтын талбай');
        await next(page);
        await page.locator('#pet-phone-hidden').check();
        await page.locator('.form-submit').click();
        await expect(page.locator('#report-success-title')).toBeVisible();
      });

      const petId = (await page.locator('.view-post').getAttribute('href'))!.split('/').pop()!;
      const link = new URL(`/pets/${petId}`, page.url()).href;
      const saved = await admin.from('pets').select('name,color,cover:pet_photos(url)').eq('id', petId).eq('created_by', owner.id).single();
      expect(saved.error).toBeNull();
      expect(saved.data).toMatchObject({ name: `Туршилт ${token}`, color: `Зүүн чих сэтэрхий ${token}` });
      expect(saved.data!.cover).toHaveLength(1);

      // The background worker normally stores these two values. Its model is too large for this test.
      const stored = await fetch(saved.data!.cover[0].url);
      expect(stored.ok).toBe(true);
      const direction = Array.from({ length: 384 }, () => Math.random() - .5);
      const length = Math.hypot(...direction);
      const indexed = await admin.from('pets').update({
        cover_fingerprint: await fingerprintStoredCover(await stored.blob()),
        dino_embedding: JSON.stringify(direction.map(value => value / length)), embedding_version: 'dinov2-small-q8-v1',
      }).eq('id', petId);
      expect(indexed.error).toBeNull();

      const visitor = await visitorContext.newPage();
      await prepare(visitor);
      const replies = collectReplies(visitor);
      await visitor.route('https://tile.openstreetmap.org/**', route => route.abort());

      await test.step('a visitor finds it with a smaller, a mirrored and a different photo of the same pet', async () => {
        // The browser model is replaced with a fixed direction. Ranking and thresholds stay real.
        await visitor.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => null } }));
        let vector = direction;
        await visitor.exposeFunction('testVector', () => vector);
        await visitor.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
          contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
          body: 'export const env={};export async function pipeline(){return async()=>({data:new Float32Array(await window.testVector())})}',
        }));
        const search = async (buffer: Buffer, status: string, label: string | null) => {
          await visitor.goto('/listings');
          await expect(visitor.locator('.listing-card-link').first()).toBeVisible();
          await visitor.locator('#match-file').setInputFiles({ name: 'seen.jpg', mimeType: 'image/jpeg', buffer });
          await expect(visitor.locator('.match-status')).toContainText(status, { timeout: 20_000 });
          if (!label) return expect(visitor.getByText(/^(Ижил|Төстэй|Бага зэрэг төстэй) зураг$/)).toHaveCount(0);
          await expect(visitor.getByText(label, { exact: true })).toHaveCount(1);
          await expect(card(visitor, petId)).toHaveCount(1);
        };
        await search(await sharp(photo).resize(400).jpeg({ quality: 60 }).toBuffer(), 'Ижил зураг олдлоо', 'Ижил зураг');
        await search(await sharp(photo).flop().jpeg({ quality: 80 }).toBuffer(), 'Ижил зураг олдлоо', 'Ижил зураг');
        await search(await petPhoto(), 'төстэй зар олдлоо', 'Төстэй зураг');
        vector = direction.map(value => -value);
        await search(await petPhoto(), 'Төстэй зар олдсонгүй.', null);
      });

      await test.step('the QR on each poster size opens this listing', async () => {
        await page.goto(`/pets/${petId}`);
        await page.getByRole('button', { name: 'Хуваалцах', exact: true }).click();
        await page.getByRole('button', { name: 'QR кодтой постер хийх', exact: true }).click();
        for (const layout of ['Пост', 'Story', 'A4']) {
          await page.getByRole('button', { name: layout, exact: true }).click();
          await expect(page.getByRole('button', { name: layout, exact: true })).toHaveAttribute('aria-pressed', 'true');
          const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Зураг татах', exact: true }).click()]);
          const file = testInfo.outputPath(`poster-${layout}.png`);
          await download.saveAs(file);
          await expectPosterQr(file, link);
        }
      });

      await test.step('a guest opens the link and reports a sighting with a photo', async () => {
        await passGuestCheck(visitor);
        await visitor.goto(link);
        await visitor.getByRole('button', { name: 'Би харсан', exact: true }).click();
        await visitor.locator('#sighting-message').fill(privateNote);
        await visitor.locator('#sighting-place').fill(privatePlace);
        await visitor.getByRole('button', { name: 'Өөр цаг', exact: true }).click();
        await visitor.locator('#sighting-date').fill('2026-12-20');
        await visitor.locator('#sighting-time').fill('13:47');
        await visitor.getByRole('button', { name: 'Газрын зургаас сонгох', exact: true }).click();
        await visitor.locator('#sighting-picker .location-map').click({ position: { x: 90, y: 90 } });
        await expect(visitor.locator('.sighting-tools [role="status"]')).toBeVisible();
        await visitor.locator('#sighting-photo').setInputFiles({ name: 'seen.jpg', mimeType: 'image/jpeg', buffer: await petPhoto() });
        await visitor.locator('.sighting-photo-consent input').check();
        // Other tests leave older jobs and nothing runs them on a schedule here. Finish those first,
        // so the request below has to deliver its own notification.
        // A parallel test can delete a job while it runs, which ends that round early.
        await expect.poll(() => runBackgroundJobs(admin).then(run => run.processed, () => -1), { timeout: 30_000 }).toBe(0);
        await visitor.getByRole('button', { name: 'Эзэнд илгээх', exact: true }).click();
        await expect(visitor.getByText('Мэдээллийг зарын эзэнд илгээлээ. Баярлалаа!').first()).toBeVisible();
      });

      const reports = await admin.from('guest_sightings').select('id,message,place,lat,lng,photo_path').eq('pet_id', petId);
      expect(reports.data).toHaveLength(1);
      const report = reports.data![0];
      expect(report).toMatchObject({ message: privateNote, place: privatePlace });
      expect(report.lat).not.toBeNull();
      const publicPhoto = `/api/sightings/guest/photo?petId=${petId}&id=${report.id}`;

      await test.step('the owner is notified, publishes the photo and hides it again', async () => {
        await expect.poll(async () => (await admin.from('notifications').select('href').eq('user_id', owner.id)).data?.map(row => row.href), { timeout: 20_000 })
          .toContain(`/pets/${petId}#guest-sightings`);
        await page.goto('/notifications');
        await page.getByRole('button', { name: 'Мэдэгдлийг нээх: Таны амьтныг харсан мэдээлэл ирлээ', exact: true }).click();
        await expect(page).toHaveURL(`/pets/${petId}#guest-sightings`);
        const inbox = page.locator('#guest-sightings');
        await inbox.getByRole('button', { name: 'Шинэ мэдээлэл нээх' }).click();
        await expect(inbox.getByText(privateNote)).toBeVisible();
        await expect(inbox.getByText(privatePlace)).toBeVisible();
        expect((await visitor.request.get(publicPhoto)).status()).toBe(404);
        await inbox.getByRole('button', { name: 'Зурагтай нь нийтлэх' }).click();
        await expect(inbox.getByRole('button', { name: 'Зургийг нийтэд харуулахгүй болгох' })).toBeEnabled();
        expect((await visitor.request.get(publicPhoto)).status()).toBe(200);
        await visitor.goto(link);
        await expect(visitor.locator('#sightings-public-panel').getByText('Зочны мэдээлэл', { exact: true })).toBeVisible();
        await expect(visitor.locator('.sighting-photo img')).toBeVisible();
        await inbox.getByRole('button', { name: 'Зургийг нийтэд харуулахгүй болгох' }).click();
        await expect(inbox.getByRole('button', { name: 'Зурагтай нь нийтлэх' })).toBeEnabled();
        expect((await visitor.request.get(publicPhoto)).status()).toBe(404);
        await visitor.reload();
        await expect(visitor.locator('#sightings-public-panel').getByText('Зочны мэдээлэл', { exact: true })).toBeVisible();
        await expect(visitor.locator('.sighting-photo img')).toHaveCount(0);
      });

      await test.step('visitors never receive the private details of the report', async () => {
        const received = await replies();
        expect(received.some(reply => reply.includes(petId))).toBe(true);
        for (const secret of [privateNote, privatePlace, String(report.lat), String(report.lng), report.photo_path, '2026-12-20T']) {
          expect(received.filter(reply => reply.includes(secret))).toEqual([]);
        }
      });
    } finally { await visitorContext.close(); }
  });
});

test('a guest on the spot can report a sighting without typing anything', async ({ page }) => {
  await withAccounts(async owner => {
    const admin = createAdminClient();
    const created = await admin.from('pets').insert({
      status: 'lost', type: 'Муур', color: 'Туршилтын зүс', district: 'Баянзүрх', place: 'Туршилтын талбай', phone: '99001122', created_by: owner.id,
    }).select('id').single();
    expect(created.error).toBeNull();
    const petId = created.data!.id;
    await prepare(page);
    await passGuestCheck(page);
    await page.route('https://tile.openstreetmap.org/**', route => route.abort());
    await page.addInitScript(() => {
      let denied = false;
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition(ok: PositionCallback, fail: PositionErrorCallback) {
          if (!denied) { denied = true; fail({ code: 1 } as GeolocationPositionError); return; }
          ok({ coords: { latitude: 47.92, longitude: 106.965 } } as GeolocationPosition);
        },
      } });
    });
    await page.goto(`/pets/${petId}`);
    await page.getByRole('button', { name: 'Би харсан', exact: true }).click();
    const form = page.locator('#sighting-form');
    const send = form.getByRole('button', { name: 'Эзэнд илгээх', exact: true });

    await test.step('an empty report is explained instead of ignored', async () => {
      await send.click();
      await expect(form.getByRole('alert')).toHaveText('Харсан газраа тэмдэглэх, эсвэл зураг, тайлбар нэмээрэй.');
    });

    await test.step('place and time take one tap each', async () => {
      const here = form.getByRole('button', { name: 'Би яг тэнд байна', exact: true });
      await here.click();
      await expect(page.getByText(/Байршлыг тань тогтоож чадсангүй/).first()).toBeVisible();
      await here.click();
      await expect(form.getByText('Цэг сонгосон', { exact: true })).toBeVisible();
      await expect(form.locator('.location-map')).toBeVisible();
      await form.getByRole('button', { name: 'Сая', exact: true }).click();
      await expect(form.getByRole('button', { name: 'Сая', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await send.click();
      await expect(page.getByText('Мэдээллийг зарын эзэнд илгээлээ. Баярлалаа!').first()).toBeVisible();
    });

    const reports = await admin.from('guest_sightings').select('message,place,lat,lng,sighted_at').eq('pet_id', petId);
    expect(reports.data).toHaveLength(1);
    expect(reports.data![0]).toMatchObject({ message: 'Энэ амьтныг харсан.', place: null, lat: 47.92, lng: 106.965 });
    expect(Date.now() - Date.parse(reports.data![0].sighted_at)).toBeLessThan(5 * 60_000);
  });
});
