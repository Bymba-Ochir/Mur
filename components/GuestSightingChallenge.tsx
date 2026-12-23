'use client';

import { useEffect, useRef, useState } from 'react';
import { GUEST_SIGHTING_CHALLENGE } from '../lib/guestSightings';
import { useLanguage } from '../lib/i18n';
import Button from './ui/Button';

type TurnstileApi = {
  render(container: HTMLElement, options: {
    sitekey: string;
    action: string;
    language: string;
    size: 'compact' | 'normal';
    callback: (token: string) => void;
    'expired-callback': () => void;
    'timeout-callback': () => void;
    'error-callback': () => boolean;
  }): string;
  remove(widgetId: string): void;
};

function currentApi() {
  return (window as Window & { turnstile?: TurnstileApi }).turnstile;
}

// next/script caches a failed request by URL, even across form remounts.
// Share one pending load, but let a user retry the official script after failure.
let loading: Promise<TurnstileApi> | undefined;
function loadTurnstile(): Promise<TurnstileApi> {
  const ready = currentApi();
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(fail, 15000);
    function fail() {
      window.clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('Turnstile unavailable'));
    }
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const api = currentApi();
      if (!api) return fail();
      window.clearTimeout(timer);
      script.onload = script.onerror = null;
      resolve(api);
    };
    document.head.appendChild(script);
  }).finally(() => { loading = undefined; });
  return loading;
}

export default function GuestSightingChallenge({ siteKey, onToken }: {
  siteKey: string;
  onToken: (token: string | null) => void;
}) {
  const { t } = useLanguage();
  const container = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'expired'>('loading');

  useEffect(() => {
    let active = true;
    let remove: (() => void) | undefined;
    function invalidate(reason: 'failed' | 'expired') {
      if (!active) return;
      onToken(null);
      setStatus(reason);
    }
    void loadTurnstile().then(api => {
      if (!active || !container.current) return;
      const el = container.current;
      setStatus('ready');
      const id = api.render(el, {
        sitekey: siteKey,
        action: GUEST_SIGHTING_CHALLENGE,
        language: 'auto',
        size: el.clientWidth < 300 ? 'compact' : 'normal',
        callback: token => {
          if (!active) return;
          setStatus('ready');
          onToken(token);
        },
        'expired-callback': () => invalidate('expired'),
        'timeout-callback': () => invalidate('expired'),
        'error-callback': () => { invalidate('failed'); return true; },
      });
      remove = () => api.remove(id);
    }).catch(() => invalidate('failed'));
    return () => {
      active = false;
      remove?.();
    };
  }, [attempt, siteKey, onToken]);

  return <>
    {status === 'loading' && <p role="status">{t('guest_sighting_captcha_loading')}</p>}
    <div ref={container} />
    {(status === 'failed' || status === 'expired') && <div>
      <p role="alert">{t(status === 'failed' ? 'guest_sighting_captcha_error' : 'guest_sighting_captcha_expired')}</p>
      <Button type="button" variant="secondary" size="sm" onClick={() => {
        onToken(null);
        setStatus('loading');
        setAttempt(current => current + 1);
      }}>{t('err_retry')}</Button>
    </div>}
  </>;
}
