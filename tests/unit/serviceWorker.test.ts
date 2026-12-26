import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

type Shown = { title: string; tag?: string; silent?: boolean; data: { url: string }; close: () => void };

// Runs the real worker file against a small stand-in for the browser, because some
// headless browsers accept a push but never list the notification it shows.
async function push(data: object, windows: { url: string; focused: boolean }[] = []) {
  const handlers = new Map<string, (event: object) => void>();
  let open: Shown[] = [];
  const showNotification = vi.fn(async (title: string, options: Omit<Shown, 'title' | 'close'>) => {
    const item: Shown = { ...options, title, close: () => { open = open.filter(other => other !== item); } };
    open.push(item);
  });
  const self = {
    addEventListener: (name: string, handler: (event: object) => void) => handlers.set(name, handler),
    registration: { showNotification, getNotifications: async ({ tag }: { tag?: string } = {}) => open.filter(item => !tag || item.tag === tag) },
  };
  const clients = { matchAll: async () => windows, openWindow: vi.fn() };
  new Function('self', 'clients', readFileSync('public/sw.js', 'utf8'))(self, clients);
  let done: Promise<unknown> = Promise.resolve();
  handlers.get('push')!({ data: { json: () => data, text: () => JSON.stringify(data) }, waitUntil: (work: Promise<unknown>) => { done = work; } });
  await done;
  return { open, showNotification };
}

const message = { title: 'Шинэ мессеж ирлээ', body: 'b', url: '/messages/one', tag: 'message:/messages/one' };

describe('push alerts in the service worker', () => {
  it('shows a sighting alert that opens the listing', async () => {
    const { open } = await push({ title: 'Мэдээлэл ирлээ', body: 'b', url: '/pets/one', tag: 'sighting:one' }, [{ url: 'https://mur.test/pets/one', focused: true }]);
    expect(open).toMatchObject([{ title: 'Мэдээлэл ирлээ', tag: 'sighting:one', data: { url: '/pets/one' } }]);
    expect(open[0].silent).toBeUndefined();
  });

  it.each([
    ['another page is open', [{ url: 'https://mur.test/listings', focused: true }]],
    ['the chat is open in the background', [{ url: 'https://mur.test/messages/one', focused: false }]],
    ['nothing is open', []],
  ])('shows a chat alert when %s', async (_, windows) => {
    expect((await push(message, windows)).open).toMatchObject([{ tag: message.tag }]);
  });

  it('closes the alert silently for the chat already being read', async () => {
    const { open, showNotification } = await push(message, [{ url: 'https://mur.test/messages/one', focused: true }]);
    expect(showNotification).toHaveBeenCalledWith(message.title, expect.objectContaining({ silent: true }));
    expect(open).toEqual([]);
  });
});
