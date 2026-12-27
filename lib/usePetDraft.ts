'use client';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { createIdempotencyKey, fingerprintSubmission, type IdempotencyAttempt } from './idempotency';
import { discardGuestDraft, moveGuestDraft, openPetDraft } from './guestPetDraft';
import { writePetDraft, type PetDraft, type PetDraftSnapshot } from './petDraftStorage';
import type { PetStatus } from './types';

type Phase = 'loading' | 'prompt' | 'editing' | 'complete';

export function usePetDraft(
  userId: string, status: PetStatus, snapshot: PetDraftSnapshot, onClaimed?: (draft: PetDraft) => void,
  /** False while it is not yet known whose draft to open. */
  ready = true,
) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [pending, setPending] = useState<PetDraft | null>(null);
  const [guest, setGuest] = useState<PetDraft | null>(null);
  const [error, setError] = useState<'' | 'form_draft_conflict' | 'form_draft_error'>('');
  const [savedSignature, setSavedSignature] = useState('');
  const mounted = useRef(false);
  const editable = useRef(false);
  const revision = useRef<string | null>(null);
  const attempt = useRef<IdempotencyAttempt | null>(null);
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const signature = fingerprintSubmission({ form: snapshot.form, coords: snapshot.coords, step: snapshot.step }, snapshot.photos);
  const hasProgress = snapshot.step > 0 || snapshot.photos.length > 0 || snapshot.coords !== null
    || Boolean(snapshot.form.type || snapshot.form.name || snapshot.form.breed || snapshot.form.color || snapshot.form.place
      || snapshot.form.phone || snapshot.form.reward || snapshot.form.hasReward || snapshot.form.district);

  const failure = useCallback((reason: unknown) => {
    const conflict = reason instanceof Error && reason.message === 'DRAFT_CONFLICT';
    if (conflict) editable.current = false;
    if (mounted.current) setError(conflict ? 'form_draft_conflict' : 'form_draft_error');
  }, []);

  const announceClaim = useEffectEvent((draft: PetDraft) => onClaimed?.(draft));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    mounted.current = true;
    openPetDraft(userId, status).then(({ draft, guest: signedOutDraft, claimed }) => {
      if (!active) return;
      revision.current = draft?.revision ?? null;
      if (draft && claimed) {
        editable.current = true;
        setPhase('editing');
        announceClaim(draft);
        return;
      }
      setGuest(signedOutDraft);
      setPending(draft);
      editable.current = !draft;
      setPhase(draft ? 'prompt' : 'editing');
    }).catch(reason => {
      if (!active) return;
      editable.current = true;
      failure(reason);
      setPhase('editing');
    });
    return () => { active = false; mounted.current = false; };
  }, [userId, status, failure, ready]);

  const save = useCallback((value: PetDraftSnapshot | null, currentAttempt: IdempotencyAttempt | null) => {
    const operation = writes.current.then(async () => {
      if (!editable.current) return false;
      if (!value) {
        // Removing the last photo or clearing the last field must clear the saved copy too.
        if (revision.current) await writePetDraft(userId, status, revision.current, null);
        revision.current = null;
        attempt.current = null;
        if (mounted.current) {
          setError('');
          setSavedSignature('');
        }
        return true;
      }
      const fingerprint = fingerprintSubmission({ status, form: value.form, coords: value.coords }, value.photos);
      const next: PetDraft = {
        ...value, version: 2, userId, status, revision: createIdempotencyKey(), updatedAt: Date.now(),
        attempt: currentAttempt?.fingerprint === fingerprint ? currentAttempt : null,
      };
      await writePetDraft(userId, status, revision.current, next);
      revision.current = next.revision;
      if (mounted.current) {
        setError('');
        setSavedSignature(fingerprintSubmission({ form: value.form, coords: value.coords, step: value.step }, value.photos));
      }
      return true;
    }).catch(reason => { failure(reason); return false; });
    writes.current = operation;
    return operation;
  }, [userId, status, failure]);

  useEffect(() => {
    if (phase !== 'editing' || (hasProgress ? signature === savedSignature : !savedSignature)) return;
    let flushed = false;
    function flush() {
      if (flushed) return;
      flushed = true;
      void save(hasProgress ? snapshot : null, attempt.current);
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') flush();
    }
    // Mobile browsers can suspend the debounce timer when switching apps.
    const timeout = setTimeout(flush, 250);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flush);
    onVisibilityChange();
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flush);
    };
  }, [phase, hasProgress, signature, savedSignature, snapshot, save]);

  function resume(): PetDraft | null {
    if (!pending) return null;
    if (guest) void discardGuestDraft(status, guest);
    setGuest(null);
    attempt.current = pending.attempt;
    editable.current = true;
    setPending(null);
    setPhase('editing');
    return pending;
  }

  /** Continue with the report filled before signing in; it replaces the account's older draft. */
  async function resumeGuest(): Promise<PetDraft | null> {
    if (!guest) return null;
    try {
      const moved = await moveGuestDraft(userId, status, guest, revision.current);
      revision.current = moved.revision;
      attempt.current = null;
      editable.current = true;
      setGuest(null);
      setPending(null);
      setPhase('editing');
      return moved;
    } catch (reason) { failure(reason); return null; }
  }

  async function discard() {
    editable.current = false;
    try {
      await writes.current;
      await writePetDraft(userId, status, revision.current, null);
      revision.current = null;
      attempt.current = null;
      if (mounted.current) {
        setPending(null);
        setError('');
        setSavedSignature('');
        setPhase('editing');
        editable.current = true;
      }
    } catch (reason) { failure(reason); }
  }

  async function saveAttempt(value: IdempotencyAttempt) {
    attempt.current = value;
    await save(snapshot, value);
  }

  /** Saves right away; false means that leaving the page would lose the report. */
  function saveNow() { return save(snapshot, attempt.current); }

  async function clear() {
    editable.current = false;
    setPhase('complete');
    await writes.current;
    try {
      await writePetDraft(userId, status, revision.current, null);
      revision.current = null;
    } catch (reason) { failure(reason); }
    attempt.current = null;
  }

  function restart() {
    editable.current = true;
    setSavedSignature('');
    setError('');
    setPhase('editing');
  }

  return {
    phase, pending, guest, error, resume, resumeGuest, discard, saveAttempt, saveNow, clear, restart,
    saving: phase === 'editing' && hasProgress && signature !== savedSignature && !error,
    saved: phase === 'editing' && hasProgress && signature === savedSignature && !error,
  };
}
