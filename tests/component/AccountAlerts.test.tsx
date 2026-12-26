import { beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
const mocks = vi.hoisted(() => ({ user: { id: 'alice' } as { id: string } | null, support: vi.fn(), has: vi.fn(), enable: vi.fn(), disable: vi.fn() }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../../lib/push', () => ({
  accountAlertSupport: mocks.support, hasAccountAlerts: mocks.has, enableAccountAlerts: mocks.enable, disableAccountAlerts: mocks.disable,
  PUSH_SUBSCRIPTION_EVENT: 'mur:push-subscription-changed',
}));
import AccountAlerts from '../../components/AccountAlerts';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const phone = (text: string) => text.replace('{device}', mn.alerts_device_phone);
const mount = () => render(<LanguageProvider><AccountAlerts action="alerts_action_lost" /></LanguageProvider>);
const pointer = (coarse: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: coarse, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
beforeEach(() => {
  vi.resetAllMocks(); mocks.user = { id: 'alice' }; pointer(true);
  mocks.support.mockReturnValue('ready'); mocks.has.mockResolvedValue(false);
  mocks.enable.mockResolvedValue(undefined); mocks.disable.mockResolvedValue(undefined);
});

it('turns alerts on in one tap and shows only what the server confirmed', async () => {
  mount();
  const button = await screen.findByRole('button', { name: phone(mn.alerts_action_lost) });
  mocks.has.mockResolvedValue(true);
  fireEvent.click(button);
  expect(await screen.findByRole('status')).toHaveTextContent(phone(mn.alerts_on));
  expect(mocks.enable).toHaveBeenCalledTimes(1);
  mocks.has.mockResolvedValue(false);
  fireEvent.click(screen.getByRole('button', { name: mn.alerts_turn_off }));
  expect(await screen.findByRole('button', { name: phone(mn.alerts_action_lost) })).toBeEnabled();
  expect(mocks.disable).toHaveBeenCalledTimes(1);
});
it('names the computer when that is the device in use', async () => {
  pointer(false); mount();
  expect(await screen.findByRole('button', { name: mn.alerts_action_lost.replace('{device}', mn.alerts_device_computer) })).toBeVisible();
});
it.each([['install-ios', mn.alerts_install_ios], ['denied', mn.alerts_denied], ['unsupported', mn.alerts_unsupported]])('explains the next step instead of a dead button (%s)', async (support, text) => {
  mocks.support.mockReturnValue(support); mount();
  expect(await screen.findByText(text)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  expect(mocks.has).not.toHaveBeenCalled();
});
it('explains a refused permission once', async () => {
  mount();
  const button = await screen.findByRole('button', { name: phone(mn.alerts_action_lost) });
  mocks.enable.mockImplementation(async () => { mocks.support.mockReturnValue('denied'); throw new Error('refused'); });
  fireEvent.click(button);
  expect(await screen.findByText(mn.alerts_denied)).toBeVisible();
  expect(screen.queryByText('refused')).toBeNull();
});
it('keeps the button and shows the reason when saving fails', async () => {
  mount();
  const button = await screen.findByRole('button', { name: phone(mn.alerts_action_lost) });
  mocks.enable.mockRejectedValue(new Error('Дахин оролдоно уу.'));
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toHaveTextContent('Дахин оролдоно уу.');
  expect(screen.getByRole('button', { name: phone(mn.alerts_action_lost) })).toBeEnabled();
});
it('offers a retry when the status cannot be read', async () => {
  mocks.has.mockRejectedValueOnce(new Error('offline')); mount();
  fireEvent.click(await screen.findByRole('button', { name: mn.err_retry }));
  expect(await screen.findByRole('button', { name: phone(mn.alerts_action_lost) })).toBeVisible();
});
it('shows nothing to a signed-out visitor', async () => {
  mocks.user = null; const { container } = mount();
  await act(async () => {});
  expect(container).toBeEmptyDOMElement();
});
