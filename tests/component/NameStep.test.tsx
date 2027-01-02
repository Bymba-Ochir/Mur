import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ update: vi.fn(), upsert: vi.fn(), router: { replace: vi.fn() }, row: { id: 'u1', display_name: '' }, fail: 0, reads: 0, user: { id: 'u1', email: 'bat.dorj99@example.com', user_metadata: { full_name: 'Google Name' } } }));
const read = async () => (m.reads++ < m.fail ? { data: null, error: new Error('offline') } : { data: m.row, error: null });
vi.mock('../../lib/supabase', () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: m.user } }) },
  from: () => ({
    upsert: async (row: unknown) => { m.upsert(row); return { error: null }; },
    select: () => ({ eq: () => ({ single: read, maybeSingle: read }) }),
    update: (row: unknown) => { m.update(row); return { eq: async () => ({ error: null }) }; },
  }),
} }));
vi.mock('next/navigation', () => ({ useRouter: () => m.router }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: m.user, loading: false }) }));
vi.mock('../../components/LoginModal', () => ({ default: () => null }));
import AuthCompletePage from '../../app/auth/complete/page';
import { DICT, LanguageProvider } from '../../lib/i18n';
import { hasChosenName, isPublicNamePart, joinName, splitName } from '../../lib/publicName';

const mn = DICT.mn;
const open = () => render(<LanguageProvider><AuthCompletePage /></LanguageProvider>);
beforeEach(() => { vi.clearAllMocks(); m.fail = 0; m.reads = 0; m.row.display_name = ''; });
afterEach(cleanup);

it.each(['', 'МӨР хэрэглэгч', 'bat.dorj99'])('asks for a name while the profile says "%s", then continues', async current => {
  m.row.display_name = current;
  open();
  expect(await screen.findByRole('heading', { name: mn.name_step_title })).toBeVisible();
  expect(m.router.replace).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(mn.name_step_surname), { target: { value: ' Бат ' } });
  fireEvent.change(screen.getByLabelText(mn.name_step_given), { target: { value: 'Дорж' } });
  fireEvent.click(screen.getByRole('button', { name: mn.name_step_save }));
  await waitFor(() => expect(m.router.replace).toHaveBeenCalledWith('/'));
  // Creating a missing profile never borrows the email or the Google name.
  expect(m.upsert).toHaveBeenCalledWith(expect.objectContaining({ display_name: '' }));
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ display_name: 'Бат Дорж' }));
});

it('keeps the form open and says why when a part is missing or is an email', async () => {
  open();
  fireEvent.change(await screen.findByLabelText(mn.name_step_given), { target: { value: 'bat@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: mn.name_step_save }));
  expect(screen.getAllByText(mn.name_step_invalid)).toHaveLength(2);
  expect(screen.getByLabelText(mn.name_step_surname)).toHaveFocus();
  expect(m.update).not.toHaveBeenCalled();
});

it.each([['a chosen name', 'Б. Болд', 0], ['an unreadable profile', '', 2]])('goes straight on with %s', async (_, name, fail) => {
  m.row.display_name = name; m.fail = fail;
  open();
  await waitFor(() => expect(m.router.replace).toHaveBeenCalledWith('/'));
  expect(screen.queryByRole('heading', { name: mn.name_step_title })).toBeNull();
});

it('still asks when the first request is dropped', async () => {
  m.fail = 1;
  open();
  expect(await screen.findByRole('heading', { name: mn.name_step_title })).toBeVisible();
  expect(m.router.replace).not.toHaveBeenCalled();
});

it('tells chosen names and safe name parts apart', () => {
  expect(hasChosenName('Bat.Dorj99', 'bat.dorj99@example.com')).toBe(false);
  expect(hasChosenName('Б. Болд', undefined)).toBe(true);
  for (const good of ['Б.', 'Өнөр', 'Бямба-Очир', "O'Neil", 'Anne Marie']) expect(isPublicNamePart(good), good).toBe(true);
  for (const bad of ['', ' ', '99112233', 'Бат 99112233', 'a@b.mn', '.']) expect(isPublicNamePart(bad), bad).toBe(false);
});

it('splits a saved name for editing and puts it back unchanged', () => {
  for (const name of ['Б. Болд', 'Anne Marie Smith']) {
    const { surname, given } = splitName(name, 'x@example.com');
    expect(joinName(surname, given)).toBe(name);
  }
  expect(splitName('Болд')).toEqual({ surname: '', given: 'Болд' });
  expect(splitName('bat.dorj99', 'bat.dorj99@example.com')).toEqual({ surname: '', given: '' });
  expect(splitName('МӨР хэрэглэгч')).toEqual({ surname: '', given: '' });
});
