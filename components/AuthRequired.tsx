'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../lib/useAuth';
import { useLanguage } from '../lib/i18n';
import LoginPanel from './ui/LoginPanel';

type AuthRequiredProps = {
  children: ReactNode;
  title?: ReactNode;
  description?: ReactNode | null;
  loginLabel?: ReactNode;
  loadingLabel?: ReactNode;
  icon?: ReactNode;
  /** What the visitor will need, shown before they sign in. */
  details?: ReactNode;
};

/**
 * Shared authentication boundary for create/edit flows.
 *
 * The gate owns session/loading/login-modal behavior while callers can provide
 * flow-specific copy. Keeping that responsibility here prevents each form from
 * reimplementing auth state handling and accidentally mounting protected form
 * hooks before a user is available.
 */
export default function AuthRequired({
  children,
  title,
  description,
  loginLabel,
  loadingLabel,
  icon,
  details,
}: AuthRequiredProps) {
  const { user, loading } = useAuth();
  const { lang, t } = useLanguage();

  const resolvedTitle = title ?? (lang === 'mn' ? 'Зар оруулахын тулд нэвтэрнэ үү' : 'Sign in to create a listing');
  const resolvedLoadingLabel = loadingLabel ?? t('detail_loading');

  if (loading) {
    return (
      <div className="state-panel" role="status" aria-busy="true">
        <span>{resolvedLoadingLabel}</span>
      </div>
    );
  }

  if (user) return children;

  return <LoginPanel heading="h2" title={resolvedTitle} description={description} icon={icon} details={details} loginLabel={loginLabel} />;
}
