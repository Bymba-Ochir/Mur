import { test, expect } from './fixtures';
import { loadEnvConfig } from '@next/env';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { createAdminClient } from '../../lib/supabaseAdmin';
import { createPublicClient } from '../../lib/supabaseClient';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('only the owner can list photos while known photo URLs stay public', async ({ request }) => {
  loadEnvConfig(resolve(__dirname, '../..'), true);
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') throw new Error('Storage tests require a local database');
  const admin = createAdminClient();
  const ids: string[] = [], paths: string[] = [];
  const account = async () => {
    const email = `photo-listing-${randomUUID()}@example.com`, password = `Local-${randomUUID()}-A1!`;
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error || !created.data.user) throw new Error('Photo fixture account failed');
    ids.push(created.data.user.id);
    const client = createPublicClient();
    const signed = await client.auth.signInWithPassword({ email, password });
    if (signed.error) throw new Error('Photo fixture login failed');
    return { id: created.data.user.id, client };
  };
  try {
    const owner = await account(), other = await account(), visitor = createPublicClient();
    const folder = `${owner.id}/my-pets/${randomUUID()}`, name = `${randomUUID()}.png`, path = `${folder}/${name}`;
    const avatar = `${owner.id}/avatar.png`, options = { contentType: 'image/png' };
    const photos = owner.client.storage.from('pet-photos'), avatars = owner.client.storage.from('avatars');
    paths.push(path);

    // The calls the app makes: upload, retry check, reload for a report, avatar replacement.
    expect((await photos.upload(path, png, options)).error).toBeNull();
    const found = await photos.list(folder, { search: name.slice(0, 36), limit: 4 });
    expect(found.data?.map(file => [file.name, file.metadata?.size])).toEqual([[name, png.length]]);
    expect((await photos.download(path)).data?.size).toBe(png.length);
    expect((await avatars.upload(avatar, png, { ...options, upsert: true })).error).toBeNull();
    expect((await avatars.upload(avatar, png, { ...options, upsert: true })).error).toBeNull();

    for (const client of [visitor, other.client]) {
      for (const [bucket, prefix] of [['pet-photos', ''], ['pet-photos', folder], ['avatars', ''], ['avatars', owner.id]]) {
        const listed = await client.storage.from(bucket).list(prefix, { limit: 1000 });
        expect(listed.data?.map(file => file.name) ?? [], `${bucket}/${prefix}`).toEqual([]);
      }
      expect((await client.storage.from('pet-photos').remove([path])).data ?? []).toEqual([]);
    }
    for (const url of [photos.getPublicUrl(path), avatars.getPublicUrl(avatar)]) {
      expect((await request.get(url.data.publicUrl)).status()).toBe(200);
    }

    expect((await photos.remove([path])).data).toHaveLength(1);
    expect((await photos.list(folder)).data).toEqual([]);
  } finally {
    await admin.storage.from('pet-photos').remove(paths);
    if (ids[0]) await admin.storage.from('avatars').remove([`${ids[0]}/avatar.png`]);
    for (const id of ids) {
      const removed = await admin.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
      await admin.from('background_jobs').delete().eq('dedupe_key', `avatar:${id}`);
    }
  }
});
