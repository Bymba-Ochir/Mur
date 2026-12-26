'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n';
import LoginModal from '../LoginModal';
import Button from './Button';
import Icon from './icons';

type LoginPanelProps = {
  title: ReactNode;
  description?: ReactNode;
  /** The page's only title is an h1; under a page header it is an h2. */
  heading?: 'h1' | 'h2';
  icon?: ReactNode;
  /** What the visitor will need, shown above the button. */
  details?: ReactNode;
  loginLabel?: ReactNode;
  /** Further actions beside the sign-in button. */
  children?: ReactNode;
};

/** The one look for every place that needs an account. It always offers the sign-in button. */
export default function LoginPanel({ title, description, heading: Heading = 'h1', icon, details, loginLabel, children }: LoginPanelProps) {
  const { t } = useLanguage();
  const [showLogin, setShowLogin] = useState(false);
  return (
    <>
      <section className="state-panel">
        <span className="state-panel__icon" aria-hidden="true">{icon ?? <Icon name="lock" size={28} />}</span>
        <Heading>{title}</Heading>
        {description ? <p>{description}</p> : null}
        {details}
        <div className="state-panel__actions">
          <Button onClick={() => setShowLogin(true)}>{loginLabel ?? t('nav_login')}</Button>
          {children}
        </div>
      </section>
      {showLogin && <LoginModal description={typeof title === 'string' ? title : undefined} onClose={() => setShowLogin(false)} />}
    </>
  );
}
