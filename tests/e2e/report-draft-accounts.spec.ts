import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';
import { test, expect } from './fixtures';

type Account = { id: string; email: string; password: string };
type Report = {
  color: string; photoColor: string; district: string; place: string; phone: string;
  gps: { latitude: number; longitude: number };
};

const accounts: Account[] = [];
const resumeHeading = (page: Page) => page.getByRole('heading', { name: 'Өмнөх зараа үргэлжлүүлэх үү?' });
const next = (page: Page) => page.getByRole('button', { name: 'Дараах', exact: true }).click();
const back = (page: Page) => page.getByRole('button', { name: 'Буцах', exact: true }).click();
const saved = (page: Page) => expect(page.locator('.draft-status')).toHaveText('Ноорог энэ төхөөрөмж дээр хадгалагдлаа.');

test.beforeAll(async ({ baseURL }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  const site = new URL(baseURL ?? 'http://localhost:3000');
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321'
    || site.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(site.hostname)) {
    throw new Error('Draft account tests require the local app and local Supabase');
  }
  for (const label of ['a', 'b']) {
    const email = `draft-account-${label}-${randomUUID()}@example.com`;
    const password = `local-${randomUUID()}-A1!`;
    const { data, error } = await createAdminClient().auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw new Error('Could not create a local draft test account');
    accounts.push({ id: data.user.id, email, password });
  }
});

test.afterAll(async () => {
  for (const { id } of accounts.splice(0)) {
    const { error } = await createAdminClient().auth.admin.deleteUser(id);
    if (error) throw new Error('Could not clean up a local draft test account');
  }
});

// Signing out revokes the session, so every sign-in needs a new one.
async function signIn(page: Page, { email, password }: Account) {
  const { data, error } = await createPublicClient().auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error('Could not sign in to a local draft test account');
  await page.evaluate(session => localStorage.setItem('sb-127-auth-token', JSON.stringify(session)), data.session);
}

async function signOut(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: 'Цэсийг нээх' }).click();
    await page.getByRole('button', { name: 'Гарах', exact: true }).click();
  } else {
    await page.getByRole('button', { name: 'Хэрэглэгчийн цэс' }).click();
    await page.getByRole('menuitem', { name: 'Гарах', exact: true }).click();
  }
  await expect(page.getByText('Нэвтрэхгүйгээр бөглөж болно.')).toBeVisible();
  await expect(page.locator('#pet-color')).toHaveValue('');
  await expect(resumeHeading(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('sb-127-auth-token'))).toBeNull();
}

function photoBytes(page: Page) {
  return page.locator('.selected-photo img').evaluateAll(images => Promise.all(images.map(async image =>
    Array.from(new Uint8Array(await (await fetch((image as HTMLImageElement).src)).arrayBuffer())))));
}

/** Fills every step and stops on the contact step. Nothing is published. */
async function fillReport(page: Page, report: Report) {
  await expect(page.locator('form.pet-form:not([inert])')).toBeVisible();
  await page.locator('#photo-input').setInputFiles({
    name: 'pet.jpg', mimeType: 'image/jpeg',
    buffer: await sharp({ create: { width: 64, height: 48, channels: 3, background: report.photoColor } }).jpeg().toBuffer(),
  });
  await expect(page.locator('.selected-photo img')).toHaveCount(1);
  const photos = await photoBytes(page);
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill(report.color);
  await next(page);
  await page.locator('#pet-district').selectOption({ label: report.district });
  await page.locator('#pet-place').fill(report.place);
  await page.context().setGeolocation(report.gps);
  await page.locator('.locate-btn').click();
  await expect(page.locator('.coordinates')).toContainText(`${report.gps.latitude.toFixed(4)}, ${report.gps.longitude.toFixed(4)}`);
  await next(page);
  await page.locator('#pet-phone').fill(report.phone);
  await saved(page);
  return photos;
}

/** The form must open directly, with no draft offered and every step empty. */
async function expectEmptyReport(page: Page) {
  await expect(page.locator('#photo-input')).toBeAttached();
  await expect(resumeHeading(page)).toHaveCount(0);
  await expect(page.locator('.selected-photo')).toHaveCount(0);
  await expect(page.locator('#pet-color')).toHaveValue('');
  await expect(page.locator('input[name="type"]:checked')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Нохой' }).check();
  await page.locator('#pet-color').fill('Түр');
  await next(page);
  await expect(page.locator('#pet-district')).toHaveValue('');
  await expect(page.locator('#pet-place')).toHaveValue('');
  await expect(page.locator('.coordinates')).toHaveCount(0);
  await page.locator('#pet-district').selectOption({ label: 'Налайх' });
  await page.locator('#pet-place').fill('Түр');
  await next(page);
  await expect(page.locator('#pet-phone')).toHaveValue('');
  await back(page);
  await back(page);
}

/** Checks every step, then returns to the contact step because the draft also remembers the step. */
async function expectRestoredReport(page: Page, report: Report, photos: number[][]) {
  await expect(resumeHeading(page)).toBeVisible();
  await page.getByRole('button', { name: 'Үргэлжлүүлэх', exact: true }).click();
  await expect(page.locator('#pet-phone')).toHaveValue(report.phone);
  await expect(page.locator('.report-summary')).toContainText(report.color);
  await back(page);
  await expect(page.locator('#pet-district')).toHaveValue(report.district);
  await expect(page.locator('#pet-place')).toHaveValue(report.place);
  await expect(page.locator('.coordinates')).toContainText(`${report.gps.latitude.toFixed(4)}, ${report.gps.longitude.toFixed(4)}`);
  await back(page);
  await expect(page.locator('#pet-color')).toHaveValue(report.color);
  await expect(page.locator('.selected-photo img')).toHaveCount(1);
  expect(await photoBytes(page)).toEqual(photos);
  await next(page);
  await next(page);
  await saved(page);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mur-onboarding-v2-seen', '1');
    localStorage.setItem('mur-analytics-consent', 'declined');
  });
});

test('two accounts sharing one browser keep separate photo drafts', async ({ page, context, isMobile }) => {
  test.setTimeout(90_000);
  const [a, b] = accounts;
  const reportA: Report = {
    color: 'Хар халзан', photoColor: 'red', district: 'Баянзүрх', place: 'Туршилтын талбай А', phone: '99 00 00 01',
    gps: { latitude: 47.92, longitude: 106.965 },
  };
  const reportB: Report = {
    color: 'Цагаан толбо', photoColor: 'blue', district: 'Хан-Уул', place: 'Туршилтын талбай Б', phone: '99 00 00 02',
    gps: { latitude: 47.89, longitude: 106.905 },
  };
  await context.grantPermissions(['geolocation']);
  await page.route('https://cdn.jsdelivr.net/npm/@huggingface/transformers@*', route => route.fulfill({
    contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
    body: 'export const env={};export async function pipeline(){return async (_,labels)=>[{label:labels[0],score:1}]}',
  }));

  let photosA: number[][] = [];
  let photosB: number[][] = [];
  await page.goto('/report-lost');

  await test.step('A saves a draft that survives a reload', async () => {
    await signIn(page, a);
    await page.reload();
    photosA = await fillReport(page, reportA);
    await page.reload();
    await expectRestoredReport(page, reportA, photosA);
  });

  await test.step('B sees nothing from A and saves a different draft', async () => {
    await signOut(page, isMobile);
    await expect(page.locator('main')).not.toContainText(reportA.color);
    await signIn(page, b);
    await page.reload();
    await expectEmptyReport(page);
    photosB = await fillReport(page, reportB);
    expect(photosB).not.toEqual(photosA);
    await page.goto('/report-found');
    await expect(page.locator('#photo-input')).toBeAttached();
    await expect(resumeHeading(page)).toHaveCount(0);
  });

  await test.step('A returns to the same draft and edits it', async () => {
    await signOut(page, isMobile);
    await signIn(page, a);
    await page.goto('/report-found');
    await expect(page.locator('#photo-input')).toBeAttached();
    await expect(resumeHeading(page)).toHaveCount(0);
    await page.goto('/report-lost');
    await expectRestoredReport(page, reportA, photosA);
    await back(page);
    await back(page);
    await page.locator('#pet-color').fill('Хар халзан, улаан хүзүүвчтэй');
    await saved(page);
  });

  await test.step('B still has the original draft after A edits theirs', async () => {
    await signOut(page, isMobile);
    await signIn(page, b);
    await page.reload();
    await expectRestoredReport(page, reportB, photosB);
  });
});

test("signing out while the user lookup is pending does not reopen the previous account's form", async ({ page, isMobile }) => {
  await page.goto('/report-lost');
  await signIn(page, accounts[0]);
  let held = 0;
  let answered = 0;
  let release = () => {};
  const signedOut = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/auth/v1/user', async route => {
    const response = await route.fetch();
    held++;
    await signedOut;
    await route.fulfill({ response });
    answered++;
  });
  await page.reload();
  await expect(page.locator('#photo-input')).toBeAttached();
  await expect.poll(() => held).toBeGreaterThan(0);
  await signOut(page, isMobile);
  release();
  // A second lookup may start meanwhile, so compare both live counts.
  await expect.poll(() => answered > 0 && answered === held).toBe(true);
  // The late reply changes React state right after it arrives; give a wrong update time to show.
  await page.waitForTimeout(500);
  await expect(page.getByText('Нэвтрэхгүйгээр бөглөж болно.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Бүртгэлтэй амьтан байгаа юу?' })).toHaveCount(0);
});
