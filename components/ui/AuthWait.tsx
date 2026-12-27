'use client';

import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

const never = () => () => {};
const isGuest = () => document.documentElement.hasAttribute('data-guest');

/**
 * A page that needs an account, until there is one. The page is sent with both parts and the first script in the page marks a
 * browser that keeps no session, so a visitor reads the sign-in message at once instead of an empty outline.
 */
export default function AuthWait({ loading, outline, guest }: { loading: boolean; outline: ReactNode; guest: ReactNode }) {
  const early = useSyncExternalStore<'both' | 'guest' | 'outline'>(never, () => (isGuest() ? 'guest' : 'outline'), () => 'both');
  // The sign-in message keeps its place when the lookup ends, so an opened sign-in window stays open.
  const shown = loading ? early : 'known';
  return (
    <>
      {(shown === 'both' || shown === 'outline') && <div className="auth-outline">{outline}</div>}
      {shown !== 'outline' && <div className={shown === 'known' ? undefined : 'auth-guest'}>{guest}</div>}
    </>
  );
}
