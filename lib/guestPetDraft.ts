import { hasGuestReportClaim, clearGuestReportClaim } from './authReturnPath';
import { createIdempotencyKey } from './idempotency';
import { GUEST_DRAFT_ID, readPetDraft, writePetDraft, type PetDraft } from './petDraftStorage';
import type { PetStatus } from './types';

export interface OpenedPetDraft {
  draft: PetDraft | null;
  /** Filled before signing in, but the account already has its own draft: the person must choose. */
  guest: PetDraft | null;
  /** The draft was just moved from the signed-out form, so it can open without asking. */
  claimed: boolean;
}

/** Copies first and deletes second: a failure in between keeps the report rather than losing it. */
export async function moveGuestDraft(
  userId: string, status: PetStatus, guest: PetDraft, expectedRevision: string | null,
): Promise<PetDraft> {
  const moved: PetDraft = {
    ...guest, version: 2, userId, revision: createIdempotencyKey(), updatedAt: Date.now(), attempt: null,
  };
  await writePetDraft(userId, status, expectedRevision, moved);
  await discardGuestDraft(status, guest);
  return moved;
}

export async function discardGuestDraft(status: PetStatus, guest: PetDraft): Promise<void> {
  clearGuestReportClaim();
  // Another open tab may have changed or removed it already; it also expires by itself.
  try { await writePetDraft(GUEST_DRAFT_ID, status, guest.revision, null); } catch { /* Nothing left to do. */ }
}

async function open(userId: string, status: PetStatus): Promise<OpenedPetDraft> {
  const draft = await readPetDraft(userId, status);
  // On a shared device only the person who signed in from the form may receive its contents.
  if (userId === GUEST_DRAFT_ID || !hasGuestReportClaim(status)) return { draft, guest: null, claimed: false };
  const guest = await readPetDraft(GUEST_DRAFT_ID, status);
  if (!guest) {
    clearGuestReportClaim();
    return { draft, guest: null, claimed: false };
  }
  if (draft) return { draft, guest, claimed: false };
  return { draft: await moveGuestDraft(userId, status, guest, null), guest: null, claimed: true };
}

const opening = new Map<string, Promise<OpenedPetDraft>>();

/** Callers that overlap share one result, so a report is moved only once. */
export function openPetDraft(userId: string, status: PetStatus): Promise<OpenedPetDraft> {
  const key = `${userId}:${status}`;
  const current = opening.get(key);
  if (current) return current;
  const result = open(userId, status).finally(() => { opening.delete(key); });
  opening.set(key, result);
  return result;
}
