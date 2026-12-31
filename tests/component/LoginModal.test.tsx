import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ google: vi.fn() }));
vi.mock('../../lib/supabaseClient', () => ({ googleLoginEnabled: true }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ loginWithEmail: vi.fn(), loginWithGoogle: mocks.google }) }));
import LoginModal from '../../components/LoginModal';
import { DICT, LanguageProvider } from '../../lib/i18n';
import { isInAppBrowser } from '../../lib/inAppBrowser';

const mn = DICT.mn;
const FACEBOOK = 'Mozilla/5.0 (Linux; Android 15; Pixel 7; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/530.0.0.0;]';
const CHROME = 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
const open = (agent: string) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent);
  render(<LanguageProvider><LoginModal onClose={vi.fn()} /></LanguageProvider>);
};
beforeEach(() => mocks.google.mockReset().mockResolvedValue(undefined));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'clipboard'); });

it.each([
  [FACEBOOK, true],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/530.0]', true],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 [FBAN/MessengerForiOS;FBAV/530.0]', true],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 400.0', true],
  [CHROME, false],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1', false],
])('recognises browsers inside other apps: %s', (agent, expected) => expect(isInAppBrowser(agent)).toBe(expected));

it('offers the link to copy inside Facebook and still allows signing in there', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  open(FACEBOOK);
  expect(screen.getByText(mn.login_inapp_how)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: mn.share_copy }));
  expect(await screen.findByRole('button', { name: mn.share_copied })).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(window.location.href);
  fireEvent.click(screen.getByRole('button', { name: mn.login_inapp_try }));
  expect(mocks.google).toHaveBeenCalledTimes(1);
});

it('shows the link itself when copying is blocked', async () => {
  open(FACEBOOK);
  fireEvent.click(screen.getByRole('button', { name: mn.share_copy }));
  expect(await screen.findByRole('textbox', { name: mn.share_copy })).toHaveValue(window.location.href);
});

it('keeps the usual Google button in a normal browser', () => {
  open(CHROME);
  expect(screen.getByRole('button', { name: mn.login_google })).toBeVisible();
  expect(screen.queryByText(mn.login_inapp_how)).toBeNull();
});

it.each([CHROME, FACEBOOK])('says what Google shares before signing in', agent => {
  open(agent);
  expect(screen.getByText(mn.login_google_note)).toBeVisible();
});
