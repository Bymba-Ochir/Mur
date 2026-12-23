import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GuestSightingChallenge from '../../components/GuestSightingChallenge';
import { DICT, LanguageProvider } from '../../lib/i18n';

type Options = {
  action: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => boolean;
  'timeout-callback': () => void;
};
function widget() {
  const api = {
    render: vi.fn((_element: HTMLElement, _options: Options) => 'widget-1'),
    remove: vi.fn(),
  };
  vi.stubGlobal('turnstile', api);
  return api;
}

function mount() {
  const onToken = vi.fn();
  const submit = vi.fn(event => event.preventDefault());
  const view = render(<LanguageProvider><form onSubmit={submit}>
    <textarea aria-label="message" defaultValue="Бор муур" />
    <GuestSightingChallenge siteKey="test" onToken={onToken} />
  </form></LanguageProvider>);
  return { ...view, onToken, submit };
}

const script = () => document.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com/turnstile"]');
const retry = () => fireEvent.click(screen.getByRole('button', { name: DICT.mn.err_retry }));
afterEach(() => {
  cleanup();
  script()?.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('reloads the failed script without losing form data or submitting the form', async () => {
  const { submit, onToken } = mount();
  const first = script()!;
  expect(first).toBeTruthy();
  fireEvent.error(first);
  expect(await screen.findByRole('alert')).toHaveTextContent(DICT.mn.guest_sighting_captcha_error);
  expect(first.isConnected).toBe(false);
  retry();
  const second = script()!;
  expect(second).not.toBe(first);
  const api = widget();
  fireEvent.load(second);
  await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
  const options = api.render.mock.calls[0][1];
  expect(options.action).toBe('guest_sighting');
  act(() => options.callback('new-token'));
  expect(onToken).toHaveBeenLastCalledWith('new-token');
  expect(screen.getByLabelText('message')).toHaveValue('Бор муур');
  expect(submit).not.toHaveBeenCalled();
});

it('offers retry when loading the script stalls', async () => {
  vi.useFakeTimers();
  const { onToken } = mount();
  await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
  expect(script()).toBeNull();
  expect(onToken).toHaveBeenLastCalledWith(null);
  expect(screen.getByRole('alert')).toHaveTextContent(DICT.mn.guest_sighting_captcha_error);
});

it.each(['expired-callback', 'timeout-callback', 'error-callback'] as const)(
  'invalidates a token on %s and ignores the removed widget after retry', async event => {
    const api = widget();
    const { onToken, unmount } = mount();
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    const old = api.render.mock.calls[0][1];
    act(() => old.callback('first'));
    act(() => { old[event](); });
    expect(onToken).toHaveBeenLastCalledWith(null);
    retry();
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(2));
    expect(api.remove).toHaveBeenCalledWith('widget-1');
    const next = api.render.mock.calls[1][1];
    act(() => { next.callback('second'); old.callback('old'); old['error-callback'](); });
    expect(onToken).toHaveBeenLastCalledWith('second');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    unmount();
    expect(api.remove).toHaveBeenCalledTimes(2);
  },
);
