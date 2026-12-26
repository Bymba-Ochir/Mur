import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => { process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'AAAA'; return { getSession: vi.fn() }; });
vi.mock('../../lib/supabase', () => ({ supabase: { auth: mocks } }));
import { accountAlertSupport, enableAccountAlerts, hasAccountAlerts, stopAccountAlertsOnSignOut } from '../../lib/push';

const device = { endpoint: 'https://fcm.googleapis.com/fcm/send/device', keys: { p256dh: 'public', auth: 'browser-secret' } };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const fetchMock = vi.fn(), requestPermission = vi.fn(), register = vi.fn(), getSubscription = vi.fn();
const registration = { pushManager: { getSubscription, subscribe: async () => ({ toJSON: () => device }) } };
function browser(permission = 'granted') {
  vi.stubGlobal('navigator', { userAgent: 'Chrome', maxTouchPoints: 5, serviceWorker: { register, ready: Promise.resolve(registration), getRegistration: async () => registration } });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission, requestPermission });
}
beforeEach(() => {
  vi.resetAllMocks(); browser();
  vi.stubGlobal('fetch', fetchMock);
  requestPermission.mockResolvedValue('granted'); register.mockResolvedValue(registration);
  getSubscription.mockResolvedValue({ toJSON: () => device });
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } });
  fetchMock.mockImplementation(async () => Response.json({ alerts: true }));
});
afterEach(() => vi.unstubAllGlobals());

it('asks permission before anything else and saves only this device', async () => {
  await enableAccountAlerts();
  expect(requestPermission.mock.invocationCallOrder[0]).toBeLessThan(register.mock.invocationCallOrder[0]);
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/push-subscriptions/alerts');
  expect(options.headers.Authorization).toBe('Bearer token');
  expect(JSON.parse(options.body)).toEqual({ ...device, enabled: true });
});
it('registers nothing when the person refuses', async () => {
  requestPermission.mockResolvedValue('denied');
  await expect(enableAccountAlerts()).rejects.toThrow();
  expect(register).not.toHaveBeenCalled(); expect(fetchMock).not.toHaveBeenCalled();
});
it('reads the account choice apart from vaccine and district alerts', async () => {
  fetchMock.mockImplementation(async () => Response.json({ subscribed: true, vaccine: true, alerts: false }));
  expect(await hasAccountAlerts()).toBe(false);
});
it('turns this device off at sign-out and never blocks signing out', async () => {
  await stopAccountAlertsOnSignOut();
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ ...device, enabled: false });
  fetchMock.mockRejectedValue(new Error('offline'));
  await expect(stopAccountAlertsOnSignOut()).resolves.toBeUndefined();
  vi.stubGlobal('Notification', undefined); vi.stubGlobal('navigator', { userAgent: 'Chrome' });
  await expect(stopAccountAlertsOnSignOut()).resolves.toBeUndefined();
});
it('knows why a device cannot receive alerts', () => {
  expect(accountAlertSupport()).toBe('ready');
  browser('denied'); expect(accountAlertSupport()).toBe('denied');
  vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5 }); expect(accountAlertSupport()).toBe('install-ios');
  vi.stubGlobal('navigator', { userAgent: IPAD, maxTouchPoints: 5 }); expect(accountAlertSupport()).toBe('install-ios');
  vi.stubGlobal('navigator', { userAgent: IPAD, maxTouchPoints: 0 }); expect(accountAlertSupport()).toBe('unsupported');
  vi.stubGlobal('navigator', { userAgent: IPHONE, maxTouchPoints: 5, standalone: true }); expect(accountAlertSupport()).toBe('unsupported');
});
