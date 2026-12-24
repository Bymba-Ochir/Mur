import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getUser: vi.fn(), onAuthStateChange: vi.fn(), signOut: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { auth } }));
import { AuthProvider, useAuth } from '../../lib/AuthProvider';

type Reply = { data: { user: { id: string } | null } };
let emit: (event: string, userId: string | null) => void;
let reply: (userId: string | null) => Promise<void>;

function Status() {
  const { user, loading } = useAuth();
  return <p>{loading ? 'loading' : user?.id ?? 'signed out'}</p>;
}

beforeEach(() => {
  let answer: (value: Reply) => void;
  auth.getUser.mockReturnValue(new Promise<Reply>(resolve => { answer = resolve; }));
  reply = userId => act(async () => answer({ data: { user: userId ? { id: userId } : null } }));
  auth.onAuthStateChange.mockImplementation(callback => {
    emit = (event, userId) => act(() => callback(event, userId ? { user: { id: userId } } : null));
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  render(<AuthProvider><Status /></AuthProvider>);
});
afterEach(cleanup);

it('stays signed out when the first user lookup answers after sign-out', async () => {
  emit('INITIAL_SESSION', 'a');
  emit('SIGNED_OUT', null);
  await reply('a');
  expect(screen.getByText('signed out')).toBeInTheDocument();
});

it.each(['a', null])('keeps the new account when a lookup for the previous one answers late with %s', async late => {
  emit('INITIAL_SESSION', 'a');
  emit('SIGNED_IN', 'b');
  await reply(late);
  expect(screen.getByText('b')).toBeInTheDocument();
});

it('still signs out a stored session that the server rejects, even after the tab regains focus', async () => {
  emit('INITIAL_SESSION', 'a');
  emit('SIGNED_IN', 'a');
  await reply(null);
  expect(screen.getByText('signed out')).toBeInTheDocument();
});

it('shows the verified user when the lookup answers before any event', async () => {
  expect(screen.getByText('loading')).toBeInTheDocument();
  await reply('a');
  expect(screen.getByText('a')).toBeInTheDocument();
});
