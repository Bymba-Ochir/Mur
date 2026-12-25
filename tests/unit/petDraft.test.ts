import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../lib/petDraftStorage', async importOriginal => ({
  ...await importOriginal<typeof import('../../lib/petDraftStorage')>(), readPetDraft: vi.fn(), writePetDraft: vi.fn(),
}));
import { GUEST_DRAFT_ID, isPetDraft, readPetDraft, writePetDraft, type PetDraft, type PetDraftSnapshot } from '../../lib/petDraftStorage';
import { usePetDraft } from '../../lib/usePetDraft';
import { hasGuestReportClaim, rememberGuestReportClaim } from '../../lib/authReturnPath';
import { fingerprintSubmission } from '../../lib/idempotency';

const userId = 'bbd603c4-f47d-4ddc-86ac-75a579fb5278';
const revision = '93c0a77d-f012-4c08-b4a3-bc0982b370fd';
const snapshot: PetDraftSnapshot = {
  form: { name: 'Муужгай', type: 'Муур', breed: '', color: 'Хар', place: 'Талбай', district: 'Баянзүрх', phone: '88112233', hasReward: false, reward: '' },
  step: 2, coords: { lat: 47.9, lng: 106.9 }, photos: [new File(['photo'], 'cat.jpg', { type: 'image/jpeg', lastModified: 1234 })],
};
function draft(): PetDraft { return { ...snapshot, version: 1, userId, status: 'lost', revision, updatedAt: Date.now(), attempt: null }; }
beforeEach(() => { vi.resetAllMocks(); vi.mocked(readPetDraft).mockResolvedValue(null); vi.mocked(writePetDraft).mockResolvedValue(); });
it('validates account, report type, expiry, photo metadata and persisted submission fingerprint', () => {
  const value = draft(); value.attempt = { key: revision, fingerprint: fingerprintSubmission({ status: 'lost', form: value.form, coords: value.coords }, value.photos) };
  expect(isPetDraft(value, userId, 'lost')).toBe(true);
  expect(isPetDraft(value, revision, 'lost')).toBe(false); expect(isPetDraft(value, userId, 'found')).toBe(false);
  expect(isPetDraft({ ...value, updatedAt: Date.now() - 8 * 86400000 }, userId, 'lost')).toBe(false);
  expect(isPetDraft({ ...value, photos: [new File(['different'], 'cat.jpg', { type: 'image/jpeg' })] }, userId, 'lost')).toBe(false);
});
it('does not overwrite an existing draft before the user resumes or discards it', async () => {
  const value = draft(); vi.mocked(readPetDraft).mockResolvedValue(value);
  const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
  await waitFor(() => expect(result.current.phase).toBe('prompt'));
  expect(writePetDraft).not.toHaveBeenCalled();
  act(() => { expect(result.current.resume()).toEqual(value); });
  await waitFor(() => expect(writePetDraft).toHaveBeenCalledWith(userId, 'lost', revision, expect.objectContaining({ photos: value.photos, step: 2 })), { timeout: 2000 });
});
it('persists the retry key before publishing, then clears the exact saved revision', async () => {
  const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
  await waitFor(() => expect(result.current.phase).toBe('editing'));
  const attempt = { key: revision, fingerprint: fingerprintSubmission({ status: 'lost', form: snapshot.form, coords: snapshot.coords }, snapshot.photos) };
  await act(() => result.current.saveAttempt(attempt));
  expect(writePetDraft).toHaveBeenLastCalledWith(userId, 'lost', null, expect.objectContaining({ attempt }));
  const saved = vi.mocked(writePetDraft).mock.calls.at(-1)![3]!;
  await act(() => result.current.clear());
  expect(writePetDraft).toHaveBeenLastCalledWith(userId, 'lost', saved.revision, null);
  expect(result.current.phase).toBe('complete');
});
it('stops stale-tab autosaves and shows a conflict instead of overwriting another tab', async () => {
  vi.mocked(writePetDraft).mockRejectedValue(new Error('DRAFT_CONFLICT'));
  const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
  await waitFor(() => expect(result.current.phase).toBe('editing'));
  await act(() => result.current.saveAttempt({ key: revision, fingerprint: 'invalid' }));
  expect(result.current.error).toBe('form_draft_conflict');
  const count = vi.mocked(writePetDraft).mock.calls.length;
  await act(() => result.current.saveAttempt({ key: revision, fingerprint: 'invalid' }));
  expect(writePetDraft).toHaveBeenCalledTimes(count);
});
it('keeps publishing available when browser storage is unavailable and shows a warning', async () => {
  vi.mocked(readPetDraft).mockRejectedValue(new Error('Quota exceeded'));
  const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
  await waitFor(() => expect(result.current.error).toBe('form_draft_error'));
  expect(result.current.phase).toBe('editing');
});

it('flushes the latest edit once when the page is hidden before the debounce expires', async () => {
  const { result, rerender } = renderHook(value => usePetDraft(userId, 'found', value), { initialProps: snapshot });
  await waitFor(() => expect(result.current.phase).toBe('editing'));
  const latest = { ...snapshot, form: { ...snapshot.form, color: 'Сүүлчийн засвар' } };
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  try {
    rerender(latest);
    expect(writePetDraft).not.toHaveBeenCalled();
    await act(async () => {
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(writePetDraft).toHaveBeenCalledTimes(1);
    expect(writePetDraft).toHaveBeenCalledWith(userId, 'found', null, expect.objectContaining(latest));
    expect(result.current.saved).toBe(true);
  } finally { visibility.mockRestore(); }
});

it('removes a saved photo-only draft when the user removes the last photo', async () => {
  const empty: PetDraftSnapshot = {
    form: { name: '', type: '', breed: '', color: '', place: '', district: '', phone: '', hasReward: false, reward: '' },
    photos: [], step: 0, coords: null,
  };
  const { result, rerender } = renderHook((value: PetDraftSnapshot) => usePetDraft(userId, 'lost', value), {
    initialProps: { ...empty, photos: snapshot.photos },
  });
  await waitFor(() => expect(result.current.phase).toBe('editing'));
  await act(async () => { window.dispatchEvent(new Event('pagehide')); });
  const saved = vi.mocked(writePetDraft).mock.calls[0][3]!;
  expect(saved.photos).toEqual(snapshot.photos);
  rerender(empty);
  await act(async () => { window.dispatchEvent(new Event('pagehide')); });
  expect(writePetDraft).toHaveBeenLastCalledWith(userId, 'lost', saved.revision, null);
  expect(result.current.saved).toBe(false);
  expect(result.current.error).toBe('');
});

it('never writes a pending draft or restores one after publishing on pagehide', async () => {
  vi.mocked(readPetDraft).mockResolvedValue(draft());
  const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
  await waitFor(() => expect(result.current.phase).toBe('prompt'));
  await act(async () => { window.dispatchEvent(new Event('pagehide')); });
  expect(writePetDraft).not.toHaveBeenCalled();
  act(() => { result.current.resume(); });
  await act(() => result.current.clear());
  await act(async () => { window.dispatchEvent(new Event('pagehide')); });
  expect(writePetDraft).toHaveBeenCalledTimes(1);
  expect(writePetDraft).toHaveBeenCalledWith(userId, 'lost', revision, null);
});

it('keeps a signed-out draft for one day only', () => {
  const value = { ...draft(), userId: GUEST_DRAFT_ID };
  expect(isPetDraft(value, GUEST_DRAFT_ID, 'lost')).toBe(true);
  expect(isPetDraft({ ...value, updatedAt: Date.now() - 2 * 86400000 }, GUEST_DRAFT_ID, 'lost')).toBe(false);
});

describe('a report filled before signing in', () => {
  const guestDraft = (): PetDraft => ({ ...draft(), userId: GUEST_DRAFT_ID });
  const stored = (own: PetDraft | null, guest: PetDraft | null) => vi.mocked(readPetDraft)
    .mockImplementation(async id => id === GUEST_DRAFT_ID ? guest : own);
  const signInFrom = (path: string) => { window.history.replaceState(null, '', path); rememberGuestReportClaim(); };
  afterEach(() => { window.localStorage.clear(); window.history.replaceState(null, '', '/'); });

  it('moves once to the account that signed in from the form and opens without asking', async () => {
    stored(null, guestDraft());
    signInFrom('/report-lost');
    const onClaimed = vi.fn();
    const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot, onClaimed));
    await waitFor(() => expect(onClaimed).toHaveBeenCalledOnce());
    expect(result.current.phase).toBe('editing');
    expect(onClaimed.mock.calls[0][0]).toMatchObject({ userId, form: snapshot.form, photos: snapshot.photos, attempt: null });
    // The copy exists under the account before the signed-out one is removed.
    expect(vi.mocked(writePetDraft).mock.calls[0]).toEqual([userId, 'lost', null, expect.objectContaining({ userId })]);
    expect(vi.mocked(writePetDraft).mock.calls[1]).toEqual([GUEST_DRAFT_ID, 'lost', revision, null]);
    expect(hasGuestReportClaim('lost')).toBe(false);
  });

  it.each([['another page', '/listings'], ['the other report type', '/report-found']])('stays hidden after signing in from %s', async (_, path) => {
    stored(null, guestDraft());
    signInFrom(path);
    const onClaimed = vi.fn();
    const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot, onClaimed));
    await waitFor(() => expect(result.current.phase).toBe('editing'));
    expect(onClaimed).not.toHaveBeenCalled();
    expect(readPetDraft).not.toHaveBeenCalledWith(GUEST_DRAFT_ID, 'lost');
  });

  it('keeps the signed-out copy when it cannot be moved', async () => {
    stored(null, guestDraft());
    signInFrom('/report-lost');
    vi.mocked(writePetDraft).mockRejectedValue(new Error('Quota exceeded'));
    const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
    await waitFor(() => expect(result.current.error).toBe('form_draft_error'));
    expect(writePetDraft).not.toHaveBeenCalledWith(GUEST_DRAFT_ID, 'lost', revision, null);
    expect(hasGuestReportClaim('lost')).toBe(true);
  });

  it('asks which one to keep when the account already has a draft', async () => {
    const own = { ...draft(), revision: 'a3c0a77d-f012-4c08-b4a3-bc0982b370fd' };
    stored(own, guestDraft());
    signInFrom('/report-lost');
    const { result } = renderHook(() => usePetDraft(userId, 'lost', snapshot));
    await waitFor(() => expect(result.current.phase).toBe('prompt'));
    expect(result.current.guest).not.toBeNull();
    expect(writePetDraft).not.toHaveBeenCalled();
    await act(async () => { expect(await result.current.resumeGuest()).toMatchObject({ userId, form: snapshot.form }); });
    expect(writePetDraft).toHaveBeenCalledWith(userId, 'lost', own.revision, expect.objectContaining({ userId }));
    expect(result.current.phase).toBe('editing');
  });

  it('reports whether the draft is on the device before leaving for sign-in', async () => {
    const { result } = renderHook(() => usePetDraft(GUEST_DRAFT_ID, 'lost', snapshot));
    await waitFor(() => expect(result.current.phase).toBe('editing'));
    await act(async () => { expect(await result.current.saveNow()).toBe(true); });
    vi.mocked(writePetDraft).mockRejectedValue(new Error('Quota exceeded'));
    await act(async () => { expect(await result.current.saveNow()).toBe(false); });
  });
});
