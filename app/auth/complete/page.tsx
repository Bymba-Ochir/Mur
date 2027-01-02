'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoginModal from '../../../components/LoginModal';
import NameStep from '../../../components/NameStep';
import Button from '../../../components/ui/Button';
import { useAuth } from '../../../lib/useAuth';
import { consumeAuthReturnPath } from '../../../lib/authReturnPath';
import { ensureMyProfile, fetchProfile } from '../../../lib/profileService';
import { hasChosenName } from '../../../lib/publicName';
import { useLanguage } from '../../../lib/i18n';
import styles from '../../recovery.module.css';

export default function AuthCompletePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { t } = useLanguage();
  const [showLogin, setShowLogin] = useState(false);
  const [askName, setAskName] = useState(false);
  const destination = useRef<string | null>(null);
  const userId = user?.id;
  const email = user?.email;

  const leave = useCallback(() => {
    destination.current ??= consumeAuthReturnPath();
    router.replace(destination.current);
  }, [router]);

  // The shared browser client processes the sign-in callback during initialization.
  useEffect(() => {
    if (loading) return;
    if (!userId) { window.history.replaceState(null, '', '/auth/complete'); return; }
    let active = true;
    // The second call covers a missing profile and a dropped request. If that fails too, the
    // sign-in still goes on and the question returns next time.
    fetchProfile(userId).catch(() => ensureMyProfile()).then(profile => hasChosenName(profile.displayName, email), () => true)
      .then(named => { if (!active) return; if (named) leave(); else setAskName(true); });
    return () => { active = false; };
  }, [email, leave, loading, userId]);

  return (
    <section className={styles.panel} aria-labelledby="login-complete-title">
      {user && askName ? (
        <>
          <h1 id="login-complete-title">{t('name_step_title')}</h1>
          <NameStep onDone={leave} />
        </>
      ) : loading || user ? (
        <>
          <h1 id="login-complete-title">{t('login_title')}</h1>
          <p className={styles.desc} role="status">{t('login_finishing')}</p>
        </>
      ) : (
        <>
          <h1 id="login-complete-title">{t('login_complete_failed')}</h1>
          <p className={styles.desc} role="alert">{t('login_complete_hint')}</p>
          <div className={styles.actions}>
            <Button className={styles.action + ' ' + styles.primary} onClick={() => setShowLogin(true)}>{t('nav_login')}</Button>
            <Button as="link" href="/" className={styles.action} variant="secondary">{t('nf_home')}</Button>
          </div>
        </>
      )}
      {showLogin && <LoginModal onClose={() => setShowLogin(false)} />}
    </section>
  );
}
