'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { accountAlertSupport, disableAccountAlerts, enableAccountAlerts, hasAccountAlerts, PUSH_SUBSCRIPTION_EVENT, type AlertSupport } from '../lib/push';
import { useLanguage, type TranslationKey } from '../lib/i18n';
import { useAuth } from '../lib/useAuth';
import { getErrorMessage } from '../lib/utils';
import Button from './ui/Button';
import Icon from './ui/icons';

type State = 'checking' | 'on' | 'off' | 'error' | Exclude<AlertSupport, 'ready'>;
const BLOCKED: Record<Exclude<AlertSupport, 'ready'>, TranslationKey> = {
  denied: 'alerts_denied', 'install-ios': 'alerts_install_ios', unsupported: 'alerts_unsupported',
};

/** Turns "I saw this" reports and chat messages into notifications on this device. */
export default function AccountAlerts({ action }: { action: TranslationKey }) {
  const { user } = useAuth();
  return user ? <DeviceAlerts key={user.id} action={action} /> : null;
}

function DeviceAlerts({ action }: { action: TranslationKey }) {
  const { t } = useLanguage();
  const [state, setState] = useState<State>('checking');
  const [phone, setPhone] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const alive = useRef(false);
  const latest = useRef(0);

  const check = useCallback(async () => {
    const version = ++latest.current;
    const show = (next: State) => { if (alive.current && version === latest.current) { setState(next); setError(''); } };
    try {
      const support = accountAlertSupport();
      show(support === 'ready' ? await hasAccountAlerts() ? 'on' : 'off' : support);
    } catch { show('error'); }
  }, []);

  useEffect(() => {
    alive.current = true;
    const refresh = () => { if (!busy.current) void check(); };
    void Promise.resolve().then(() => {
      if (!alive.current) return;
      setPhone(window.matchMedia('(pointer: coarse)').matches);
      refresh();
    });
    window.addEventListener('focus', refresh);
    window.addEventListener(PUSH_SUBSCRIPTION_EVENT, refresh);
    return () => { alive.current = false; window.removeEventListener('focus', refresh); window.removeEventListener(PUSH_SUBSCRIPTION_EVENT, refresh); };
  }, [check]);

  async function change(enable: boolean) {
    if (busy.current) return;
    busy.current = true; setSaving(true); setError('');
    let failure = '';
    try { await (enable ? enableAccountAlerts() : disableAccountAlerts()); }
    catch (reason) { failure = getErrorMessage(reason); }
    busy.current = false;
    await check();
    if (!alive.current) return;
    // A refused permission already has its own explanation.
    if (failure && accountAlertSupport() === 'ready') setError(failure);
    setSaving(false);
  }

  const device = t(phone ? 'alerts_device_phone' : 'alerts_device_computer');
  return (
    <div className="account-alerts" aria-busy={saving || state === 'checking'}>
      {state === 'on' ? (
        <div className="alerts-on">
          <p role="status"><Icon name="check" size={16} aria-hidden="true" /> {t('alerts_on').replace('{device}', device)}</p>
          <button type="button" onClick={() => void change(false)} disabled={saving}>{t('alerts_turn_off')}</button>
        </div>
      ) : state === 'error' ? (
        <div className="alerts-on">
          <p role="alert">{t('listings_notify_status_error')}</p>
          <button type="button" onClick={() => { setState('checking'); void check(); }}>{t('err_retry')}</button>
        </div>
      ) : state === 'off' || state === 'checking' ? (
        <Button variant="secondary" onClick={() => void change(true)} disabled={saving || state === 'checking'}>
          <Icon name="bell" size={16} />{saving ? t('alerts_saving') : t(action).replace('{device}', device)}
        </Button>
      ) : (
        <p className="alerts-blocked"><Icon name="info" size={16} aria-hidden="true" /> <span>{t(BLOCKED[state])}</span></p>
      )}
      {error && <p className="alerts-error" role="alert">{error}</p>}
      <style jsx>{`
        .account-alerts { min-height: var(--touch-target); }
        p { margin: 0; font-size: var(--text-sm); line-height: 1.5; }
        .alerts-on { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--sp-3); }
        .alerts-on p { display: flex; align-items: center; gap: var(--sp-2); min-height: var(--touch-target); color: var(--text-primary); }
        .alerts-on p :global(svg) { flex: none; color: var(--success); }
        .alerts-on button { min-height: var(--touch-target); padding: 0 var(--sp-1); border: 0; background: transparent; color: var(--field-label); font: 600 var(--text-sm) var(--font-body); text-decoration: underline; cursor: pointer; }
        .alerts-on button:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; border-radius: 4px; }
        .alerts-blocked { display: flex; gap: var(--sp-2); padding: var(--sp-3); color: var(--text-secondary); background: var(--surface-3); border-radius: var(--r-md); }
        .alerts-blocked :global(svg) { flex: none; margin-top: 3px; }
        .alerts-error { margin-top: var(--sp-2); color: var(--alert); }
        @media (max-width: 640px) { .account-alerts :global(.btn-base) { width: 100%; } }
      `}</style>
    </div>
  );
}
