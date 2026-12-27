import { test, expect } from './fixtures';
import { loadEnvConfig } from '@next/env';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { Session } from '@supabase/supabase-js';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

let session: Session | null = null;
let userId: string | null = null;

test.beforeAll(async () => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') {
    throw new Error('Report form tests require local Supabase on 127.0.0.1:54321');
  }
  const email = `report-form-${randomUUID()}@example.com`;
  const password = `local-${randomUUID()}-A1!`;
  const { data, error } = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error('Could not create a local form test account');
  userId = data.user.id;
  const signedIn = await createPublicClient().auth.signInWithPassword({ email, password });
  if (signedIn.error || !signedIn.data.session) throw new Error('Could not sign in to the local form test account');
  session = signedIn.data.session;
});

test.afterAll(async () => {
  if (!userId) return;
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  if (error) throw new Error('Could not clean up the local form test account');
});

test.beforeEach(async ({ page, baseURL }) => {
  const site = new URL(baseURL ?? 'http://localhost:3000');
  if (site.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(site.hostname)) throw new Error('Form tests require a local app');
  await page.addInitScript(({ origin, authSession }) => {
    if (location.origin !== origin) return;
    localStorage.setItem('mur-onboarding-v2-seen', '1');
    localStorage.setItem('mur-analytics-consent', 'declined');
    localStorage.setItem('sb-127-auth-token', JSON.stringify(authSession));
  }, { origin: site.origin, authSession: session });
});

test.describe('Алдсан мэдэгдэх форм (3 алхам, submit хийхгүй)', () => {
  test('заавал талбар дутуу үед алдааг харуулж, дараагийн алхам руу шилжихгүй', async ({ page }) => {
    await page.goto('/report-lost');
    await expect(page.locator('#photo-input')).toBeAttached();
    await page.getByRole('button', { name: /Дараах/ }).click();
    // Nothing is preselected, so a cat cannot be posted as a dog by accident.
    await expect(page.getByText('Амьтны төрлийг сонгоно уу.', { exact: true })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Нохой' })).toBeFocused();
    await page.getByRole('radio', { name: 'Муур' }).check();
    await expect(page.getByText('Амьтны төрлийг сонгоно уу.', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: /Дараах/ }).click();
    await expect(page.getByText('Амьтны онцгой шинж тэмдгийг оруулна уу.', { exact: true })).toBeVisible();
    await expect(page.locator('.progress-text')).toContainText('1/3');
    await expect(page.locator('#pet-color')).toBeFocused();
  });

  test('онцгой шинж тэмдэг бөглөсний дараа байршлын алхам руу шилжинэ', async ({ page }) => {
    await page.goto('/report-lost');
    await page.getByRole('radio', { name: 'Нохой' }).check();
    await page.getByLabel('Онцгой шинж тэмдэг *', { exact: true }).fill('хар халзан');
    await page.getByRole('button', { name: /Дараах/ }).click();
    await expect(page.locator('.progress-text')).toContainText('2/3');
    await expect(page.getByRole('heading', { name: '2/3: Байршил' })).toBeFocused();
  });

  test('явцын заагч (PawTrail) 3 алхмыг харуулна', async ({ page }) => {
    await page.goto('/report-lost');
    await expect(page.locator('.progress-text')).toContainText('1/3');
    await expect(page.getByRole('list', { name: 'Формын алхмууд' }).getByRole('listitem')).toHaveCount(3);
    await page.getByRole('radio', { name: 'Нохой' }).check();
    await page.locator('#pet-color').fill('Хар халзан');
    await page.getByRole('button', { name: /Дараах/ }).click();
    await expect(page.locator('.progress-text')).toContainText('2/3');
  });

  test('"Буцах" товч өмнөх алхам руу буцаана', async ({ page }) => {
    await page.goto('/report-lost');
    await page.getByRole('radio', { name: 'Нохой' }).check();
    await page.locator('#pet-color').fill('Хар халзан');
    await page.getByRole('button', { name: /Дараах/ }).click();
    await expect(page.locator('.progress-text')).toContainText('2/3');
    await page.getByRole('button', { name: /Буцах/ }).click();
    await expect(page.locator('.progress-text')).toContainText('1/3');
    await expect(page.getByRole('heading', { name: '1/3: Мэдээлэл' })).toBeFocused();
  });

  test('desktop дэлгэцэнд preview карт харагдана', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Preview зөвхөн ≥860px дэлгэцэнд харагддаг');
    await page.goto('/report-lost');
    await expect(page.getByText('Ийм харагдана')).toBeVisible();
  });
});


test('нооргийг сэргээж, зарын төрлөөр тусгаарлан, өөр tab-ийн өөрчлөлтийг дарж бичихгүй', async ({ page, context }) => {
  await page.goto('/report-lost');
  await page.locator('#pet-color').fill('Хар халзан');
  await expect(page.getByText('Ноорог энэ төхөөрөмж дээр хадгалагдлаа.', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
  await expect(page.locator('#pet-color')).toHaveValue('Хар халзан');
  await expect(page.getByText('Ноорог энэ төхөөрөмж дээр хадгалагдлаа.', { exact: true })).toBeVisible();
  const other = await context.newPage();
  try {
    await other.goto(page.url());
    await other.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
    await expect(other.getByText('Ноорог энэ төхөөрөмж дээр хадгалагдлаа.', { exact: true })).toBeVisible();
    await page.locator('#pet-color').fill('Цагаан');
    await expect(page.locator('.draft-status[role="alert"]')).toContainText('Ноорог өөр цонхонд өөрчлөгдсөн байна.');
    await other.reload();
    await other.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
    await expect(other.locator('#pet-color')).toHaveValue('Хар халзан');
    await other.goto('/report-found');
    await expect(other.locator('#photo-input')).toBeAttached();
    await expect(other.getByRole('heading', { name: 'Өмнөх зараа үргэлжлүүлэх үү?' })).toHaveCount(0);
    await other.goto('/report-lost');
    await other.getByRole('button', { name: 'Шинээр эхлэх', exact: true }).click();
    await expect(other.locator('.progress-text')).toContainText('1/3');
    await other.reload();
    await expect(other.locator('#photo-input')).toBeAttached();
    await expect(other.getByRole('heading', { name: 'Өмнөх зараа үргэлжлүүлэх үү?' })).toHaveCount(0);
  } finally { await other.close(); }
});

async function completeReport(page: import('@playwright/test').Page, color: string, type = 'Нохой') {
  await page.getByRole('radio', { name: type }).check();
  await page.locator('#pet-color').fill(color);
  const next = page.getByRole('button', { name: 'Дараах', exact: true });
  await next.click();
  await page.locator('#pet-district').selectOption({ label: 'Баянзүрх' });
  await page.locator('#pet-place').fill('Туршилтын талбай');
  await next.click();
  await page.locator('#pet-phone-hidden').check();
}

test('an offline draft survives and retrying a lost reply reuses the committed report', async ({ page, context }) => {
  if (!userId) throw new Error('Missing local test user');
  const admin = createAdminClient();
  const ids: string[] = [];
  const color = 'Халзан ' + randomUUID();
  await page.route('**/rest/v1/rpc/publish_pet_report', async route => {
    ids.push(route.request().postDataJSON().target_id);
    if (ids.length > 1) return route.continue();
    const committed = await route.fetch();
    expect(committed.ok()).toBeTruthy();
    await route.abort('connectionreset');
  });
  try {
    await page.goto('/report-found');
    await expect(page.locator('#pet-color')).toBeEnabled();
    await context.setOffline(true);
    await completeReport(page, color);
    await expect(page.locator('.connection-warning')).toBeVisible();
    await expect(page.locator('.form-submit')).toBeDisabled();
    await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
    await context.setOffline(false);
    await expect(page.locator('.form-submit')).toBeEnabled();
    expect(ids).toHaveLength(0);
    await page.locator('.form-submit').click();
    await expect(page.locator('.submit-error')).toContainText('баталгаажуулж чадсангүй');
    await page.reload();
    await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
    await expect(page.locator('.progress-text')).toContainText('3/3');
    await expect(page.locator('#pet-phone-hidden')).toBeChecked();
    await expect(page.locator('.report-summary')).toContainText(color);
    await page.locator('.form-submit').click();
    await expect(page.locator('#report-success-title')).toBeVisible();
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    const rows = await admin.from('pets').select('id,phone_hidden').eq('created_by', userId).eq('color', color);
    expect(rows.error).toBeNull();
    expect(rows.data).toEqual([{ id: ids[0], phone_hidden: true }]);
  } finally {
    await context.setOffline(false);
    const cleanup = await admin.from('pets').delete().eq('created_by', userId).eq('color', color);
    if (cleanup.error) throw cleanup.error;
  }
});

test('a new report matching the owner’s active report offers a choice before publishing', async ({ page }) => {
  if (!userId) throw new Error('Missing local test user');
  const admin = createAdminClient();
  const token = randomUUID();
  const first = 'ХАР ' + token;
  const second = 'хар   ' + token;
  try {
    await page.goto('/report-lost');
    await completeReport(page, first);
    await page.locator('.form-submit').click();
    await expect(page.locator('#report-success-title')).toBeVisible();
    const original = await page.locator('.view-post').getAttribute('href');
    expect(original).toMatch(/^\/pets\//);
    await page.locator('.add-another').click();
    await completeReport(page, second);
    await page.locator('.form-submit').click();
    await expect(page.locator('.similar-report a')).toHaveAttribute('href', original!);
    await expect(page.locator('#pet-phone-hidden')).toBeChecked();
    const rows = await admin.from('pets').select('id').eq('created_by', userId).like('color', '%' + token);
    expect(rows.error).toBeNull();
    expect(rows.data).toHaveLength(1);
    await page.getByRole('button', { name: 'Шинэ зар нийтлэх', exact: true }).click();
    await expect(page.locator('#report-success-title')).toBeVisible();
    await expect(page.locator('.view-post')).not.toHaveAttribute('href', original!);
  } finally {
    const cleanup = await admin.from('pets').delete().eq('created_by', userId).like('color', '%' + token);
    if (cleanup.error) throw cleanup.error;
  }
});

test('a type-only draft is saved and older step IDs reopen the correct screen', async ({ page }) => {
  await page.goto('/report-found');
  await page.getByRole('radio', { name: 'Муур' }).check();
  await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
  const resume = page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true });
  await page.reload();
  await resume.click();
  await expect(page.getByRole('radio', { name: 'Муур' })).toBeChecked();
  await completeReport(page, 'Том хар толбо', 'Муур');
  await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');

  for (const [legacy, current] of [[1, 1], [2, 2], [3, 3]]) {
    await page.goto('/report-lost');
    await page.evaluate(({ key, legacy }) => new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('mur-pet-drafts');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('drafts', 'readwrite');
        const drafts = tx.objectStore('drafts');
        const read = drafts.get(key);
        read.onsuccess = () => drafts.put({ ...read.result, step: legacy }, key);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    }), { key: userId + ':found', legacy });
    await page.goto('/report-found');
    await resume.click();
    await expect(page.locator('.progress-text')).toContainText(current + '/3');
    if (legacy === 1) await expect(page.locator('#pet-color')).toHaveValue('Том хар толбо');
    if (legacy === 2) await expect(page.locator('#pet-place')).toHaveValue('Туршилтын талбай');
    if (legacy === 3) await expect(page.locator('#pet-phone-hidden')).toBeChecked();
    await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
  }
});

async function mockPhotoCheck(page: import('@playwright/test').Page) {
  await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
    contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
    body: 'export const env={};export async function pipeline(){return async (_,labels)=>[{label:labels[0],score:1}]}',
  }));
}

test('separate photo picks survive resume, respect the limit and allow keyboard removal', async ({ page }) => {
  await mockPhotoCheck(page);
  const files = await Promise.all(['red', 'green', 'blue', 'yellow', 'purple'].map(async color => ({
    name: color + '.jpg', mimeType: 'image/jpeg',
    buffer: await sharp({ create: { width: 64, height: 48, channels: 3, background: color } }).jpeg().toBuffer(),
  })));
  await page.goto('/report-lost');
  await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
  const input = page.locator('#photo-input');
  const previews = page.locator('.selected-photo img');
  await input.setInputFiles(files[0]);
  await expect(previews).toHaveCount(1);
  await input.setInputFiles(files[1]);
  await expect(previews).toHaveCount(2);
  const add = page.getByRole('button', { name: /Зураг нэмэх/ });
  await expect(add).toBeVisible();
  await input.setInputFiles(files.slice(2));
  await expect(previews).toHaveCount(4);
  await expect(add).toHaveCount(0);
  await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
  await page.reload();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
  await expect(previews).toHaveCount(4);
  const names = await page.evaluate(async id => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('mur-pet-drafts');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<string[]>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').get(id + ':lost');
        request.onsuccess = () => resolve(request.result.photos.map((f: File) => f.name));
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  }, userId);
  expect(names).toEqual(files.slice(0, 4).map(f => f.name));
  await page.getByRole('button', { name: '2: Зураг хасах' }).press('Enter');
  await expect(previews).toHaveCount(3);
  await expect(add).toBeVisible();
  await input.setInputFiles(files[4]);
  await expect(previews).toHaveCount(4);
});

test('location denial allows manual entry, retry and removing the pin', async ({ page }) => {
  await page.addInitScript(() => {
    let denied = true;
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(ok: PositionCallback, fail: PositionErrorCallback) {
        if (denied) { denied = false; fail({ code: 1 } as GeolocationPositionError); return; }
        ok({ coords: { latitude: 47.92, longitude: 106.965 } } as GeolocationPosition);
      },
    } });
  });
  await page.goto('/report-found');
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill('Цагаан');
  await page.getByRole('button', { name: 'Дараах', exact: true }).click();
  const locate = page.locator('.locate-btn');
  await locate.click();
  await expect(page.getByText(/Байршлын зөвшөөрөл олгогдоогүй/)).toBeVisible();
  await expect(locate).toBeEnabled();
  await page.locator('#pet-district').selectOption({ label: 'Хан-Уул' });
  await page.locator('#pet-place').fill('Туршилтын талбай');
  await locate.click();
  await expect(page.locator('.coordinates')).toContainText('47.9200, 106.9650');
  await expect(page.locator('#pet-district')).toHaveValue('Хан-Уул');
  await page.getByRole('button', { name: 'Цэг арилгах' }).click();
  await expect(page.locator('.coordinates')).toHaveCount(0);
  await page.getByRole('button', { name: 'Дараах', exact: true }).click();
  await expect(page.locator('.report-summary')).toContainText('Хан-Уул · Туршилтын талбай');
  await expect(page.locator('.location-review')).toHaveCount(0);
});

test('a stalled location request expires and a late response cannot replace manual input', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(ok: PositionCallback) {
        window.addEventListener('test-gps-ready', () => ok({
          coords: { latitude: 47.92, longitude: 106.965 },
        } as GeolocationPosition), { once: true });
      },
    } });
  });
  await page.goto('/report-lost');
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill('Хар');
  await page.getByRole('button', { name: 'Дараах', exact: true }).click();
  const locate = page.locator('.locate-btn');
  await page.clock.install();
  await locate.click();
  await expect(locate).toBeDisabled();
  await page.clock.fastForward(10500);
  await expect(locate).toBeEnabled();
  await page.evaluate(() => { window.dispatchEvent(new Event('test-gps-ready')); });
  await expect(page.locator('.coordinates')).toHaveCount(0);
  await locate.click();
  await page.locator('#pet-district').selectOption({ label: 'Хан-Уул' });
  await page.evaluate(() => { window.dispatchEvent(new Event('test-gps-ready')); });
  await expect(page.locator('#pet-district')).toHaveValue('Хан-Уул');
  await expect(page.locator('.coordinates')).toHaveCount(0);
});

test('a browser rejecting native File storage restores the same image bytes after reload', async ({ page }) => {
  await mockPhotoCheck(page);
  await page.goto('/report-found');
  await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
  const input = page.locator('#photo-input');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'drafts' && value?.photos?.[0] instanceof File) {
        document.documentElement.dataset.rejectedFile = 'true';
        throw new DOMException('Cannot clone a File', 'DataCloneError');
      }
      return put.call(this, value, key);
    };
  });
  await input.setInputFiles({
    name: 'sample.jpg', mimeType: 'image/jpeg',
    buffer: await sharp({ create: { width: 40, height: 60, channels: 3, background: '#a0522d' } }).jpeg().toBuffer(),
  });
  const image = page.locator('.selected-photo img');
  const imageBytes = () => image.evaluate(async img =>
    Array.from(new Uint8Array(await (await fetch((img as HTMLImageElement).src)).arrayBuffer())));
  await expect(page.locator('.draft-status')).toContainText('хадгалагдлаа');
  await expect(page.locator('html')).toHaveAttribute('data-rejected-file', 'true');
  const original = await imageBytes();
  expect(original.length).toBeGreaterThan(0);
  await page.reload();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
  await expect(image).toBeVisible();
  expect(await imageBytes()).toEqual(original);
});

test('after publishing, the next steps come in order and work from the same screen', async ({ page }, testInfo) => {
  if (!userId) throw new Error('Missing local test user');
  const admin = createAdminClient();
  const color = `Нийтэлсний дараа ${randomUUID()}`;
  try {
    await page.goto('/report-lost');
    await completeReport(page, color);
    await page.locator('.form-submit').click();
    const title = page.locator('#report-success-title');
    await expect(title).toBeVisible();
    await expect(title).toBeFocused();
    await expect(title).toBeInViewport();
    await expect(page.locator('.next-steps h3')).toHaveText(['Facebook группт тавих', 'Постер наах', 'Мэдээллээ шалгаж байх']);
    await expect(page.locator('.next-steps .account-alerts')).toBeVisible();
    const path = await page.locator('.view-post').getAttribute('href');
    await expect(page.locator('.next-steps .fb')).toHaveAttribute('href', new RegExp(encodeURIComponent(path!) + '$'));
    await expect(page.getByRole('button', { name: 'QR кодтой постер хийх' })).toBeVisible();
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath(`next-steps-${width}.png`), fullPage: true });
    }
    await page.getByRole('button', { name: 'QR кодтой постер хийх' }).click();
    await expect(page.locator('.next-steps canvas')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath('next-steps-poster.png'), fullPage: true });
  } finally {
    const cleanup = await admin.from('pets').delete().eq('created_by', userId).eq('color', color);
    if (cleanup.error) throw cleanup.error;
  }
});
