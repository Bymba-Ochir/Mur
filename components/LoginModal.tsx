'use client';
import { useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../lib/useAuth';
import { googleLoginEnabled } from '../lib/supabaseClient';
import { useLanguage } from '../lib/i18n';
import { isInAppBrowser } from '../lib/inAppBrowser';
import Button from './ui/Button';
import Modal from './ui/Modal';
import FieldHint from './ui/FieldHint';
import styles from './LoginModal.module.css';

const subscribe = () => () => {};

export default function LoginModal({ onClose, description }: { onClose: () => void; description?: string }) {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const { t } = useLanguage();
  const [openingGoogle, setOpeningGoogle] = useState(false);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inApp = useSyncExternalStore(subscribe, () => isInAppBrowser(navigator.userAgent), () => false);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'error'>('idle');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopy('copied');
    } catch {
      setCopy('error');
    }
  }

  async function handleGoogle() {
    setErr(null);
    setOpeningGoogle(true);
    try {
      await loginWithGoogle();
    } catch {
      setErr(t('login_google_error'));
    } finally {
      setOpeningGoogle(false);
    }
  }

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null);
    try {
      await loginWithEmail(email);
      setSent(true);
    } catch {
      setErr(t('login_error'));
    }
  }

  return (
    <Modal open onClose={onClose} title={t('login_title')} closeLabel={t('close')} width="sm" panelClassName={styles.panel}>
        {!sent && description && <p className={styles.lead}>{description}</p>}
        {sent ? (
          <p className={styles.lead} role="status">{t('login_sent')}</p>
        ) : googleLoginEnabled ? (
          <>
            {inApp ? <>
              <p className={styles.notice}>{t('login_inapp')} <strong>{t('login_inapp_how')}</strong></p>
              <Button className={styles.submit} onClick={copyLink} aria-live="polite">{t(copy === 'copied' ? 'share_copied' : 'share_copy')}</Button>
              {copy === 'error' && <>
                <p className={styles.error} role="alert">{t('share_copy_error')}</p>
                <input readOnly aria-label={t('share_copy')} value={window.location.href} onFocus={event => event.target.select()} />
              </>}
            </> : !description && <p className={styles.lead}>{t('login_google_hint')}</p>}
            <Button className={styles.submit} variant={inApp ? 'secondary' : 'primary'} onClick={handleGoogle} disabled={openingGoogle} aria-busy={openingGoogle}>
              {t(openingGoogle ? 'login_google_opening' : inApp ? 'login_inapp_try' : 'login_google')}
            </Button>
            {err && <p className={styles.error} role="alert">{err}</p>}
            <p className={styles.privacy}>{t('login_google_note')}</p>
          </>
        ) : (
          <form onSubmit={handleSend}>
            <label htmlFor="login-email">{t('login_email_label')}</label>
            <FieldHint mn="Нууц үг шаардахгүй. Энэ имэйл рүү нэг удаагийн нэвтрэх холбоос очно. Ирэхгүй бол Spam/Junk хавтсаа шалгана уу." en="No password is needed. A one-time sign-in link will be sent to this email. Check Spam/Junk if it does not arrive." />
            <input
              id="login-email"
              type="email" autoComplete="email" required value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ta@jishee.mn"
              aria-describedby={err ? 'login-error' : undefined}
            />
            {err && <p id="login-error" className={styles.error} role="alert">{err}</p>}
            <Button className={styles.submit} type="submit">{t('login_button')}</Button>
          </form>
        )}
    </Modal>
  );
}
