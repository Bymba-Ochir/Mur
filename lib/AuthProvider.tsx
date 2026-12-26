// lib/AuthProvider.tsx
// Supabase session-ийг НЭГ удаа татаж, onAuthStateChange listener-ийг НЭГ
// үүсгэн бүх хэрэглэгчид (Navbar, admin, my-pets, PetDetail, VolunteerBadge)
// контекстээс уншина. Хуучнаар useAuth() бүр өөрийн listener үүсгэдэг байсан.
'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from './supabase';
import { rememberGoogleReturnPath, rememberGuestReportClaim, rememberEmailReturnPath } from './authReturnPath';
import { stopAccountAlertsOnSignOut } from './push';
import type { User } from '@supabase/supabase-js';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  loginWithEmail: (email: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    // A sign-out or account switch is newer than the first lookup, whose late reply must not undo it.
    let accountChanged = false;
    let accountId: string | null | undefined;
    // getUser() — шинэ supabase-js-д getSession()-ээс илүүдэхүйц (token verify)
    supabase.auth.getUser()
      .then(({ data }) => { if (active && !accountChanged) setUser(data.user ?? null); })
      .catch(() => { if (active && !accountChanged) setUser(null); })
      .finally(() => { if (active) setLoading(false); });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const nextId = session?.user.id ?? null;
      if (event !== 'INITIAL_SESSION' && nextId !== accountId) accountChanged = true;
      accountId = nextId;
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const loginWithEmail = async (email: string): Promise<void> => {
    rememberGuestReportClaim();
    const origin = window.location.origin;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: rememberEmailReturnPath() ? new URL('/auth/complete', origin).href : origin },
    });
    if (error) throw error;
  };

  const loginWithGoogle = async (): Promise<void> => {
    rememberGoogleReturnPath();
    rememberGuestReportClaim();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: new URL('/auth/complete', window.location.origin).href },
    });
    if (error) throw error;
  };

  const logout = async (): Promise<void> => {
    // The next person on this device must not receive this account's alerts.
    await stopAccountAlertsOnSignOut();
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginWithEmail, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth нь AuthProvider дотор ашиглагдах ёстой');
  return ctx;
}
