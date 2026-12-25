import { DISTRICTS } from './districts';
import type { PetFormData } from './usePetForm';
import type { PetStatus } from './types';
import { fingerprintSubmission, isIdempotencyKey, type IdempotencyAttempt } from './idempotency';

export interface PetDraftSnapshot {
  form: PetFormData;
  step: number;
  coords: { lat: number; lng: number } | null;
  photos: File[];
}

export interface PetDraft extends PetDraftSnapshot {
  version: 1 | 2;
  userId: string;
  status: PetStatus;
  revision: string;
  updatedAt: number;
  attempt: IdempotencyAttempt | null;
}

const STORE = 'drafts';
const DAY = 24 * 60 * 60 * 1000;
const MAX_AGE = 7 * DAY;
/** Owner of a report filled before signing in. Anyone using the browser can open it, so it is kept for one day. */
export const GUEST_DRAFT_ID = 'guest';
const MAX_PHOTO_BYTES = 16 * 1024 * 1024;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('mur-pet-drafts', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error);
    let blocked = false;
    request.onblocked = () => { blocked = true; reject(new Error('Draft storage is blocked')); };
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
  });
}

export function isPetDraft(value: unknown, userId: string, status: PetStatus): value is PetDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as PetDraft;
  const form = draft.form;
  return (draft.version === 1 || draft.version === 2) && draft.userId === userId && draft.status === status
    && isIdempotencyKey(draft.revision) && Number.isFinite(draft.updatedAt)
    && Date.now() - draft.updatedAt <= (userId === GUEST_DRAFT_ID ? DAY : MAX_AGE)
    && Number.isInteger(draft.step) && draft.step >= 0 && draft.step <= 3
    && Boolean(form) && typeof form === 'object'
    && ['name', 'breed', 'color', 'place', 'phone', 'reward'].every(key => {
      const text = form[key as keyof PetFormData];
      return typeof text === 'string' && text.length <= 500;
    })
    && ['', 'Нохой', 'Муур', 'Бусад'].includes(form.type)
    && (form.district === '' || DISTRICTS.includes(form.district)) && typeof form.hasReward === 'boolean'
    && (form.phoneHidden === undefined || typeof form.phoneHidden === 'boolean')
    && (draft.coords === null || Boolean(draft.coords
      && Number.isFinite(draft.coords.lat) && Math.abs(draft.coords.lat) <= 90
      && Number.isFinite(draft.coords.lng) && Math.abs(draft.coords.lng) <= 180))
    && Array.isArray(draft.photos) && draft.photos.length <= 4
    && draft.photos.every(file => file instanceof File && file.type.startsWith('image/'))
    && draft.photos.reduce((bytes, file) => bytes + file.size, 0) <= MAX_PHOTO_BYTES
    && (draft.attempt === null || Boolean(draft.attempt
      && isIdempotencyKey(draft.attempt.key)
      && draft.attempt.fingerprint === fingerprintSubmission({ status, form, coords: draft.coords }, draft.photos)));
}

// In some WebKit contexts IndexedDB rejects File/Blob but accepts ArrayBuffer.
// Keep native File storage where possible and preserve the retry fingerprint in both formats.
type StoredPhoto = { bytes: ArrayBuffer; name: string; type: string; lastModified: number };
type StoredDraft = Omit<PetDraft, 'photos'> & { photos: File[] | StoredPhoto[] };
let usePhotoBytes = false;

function restorePhotos(value: unknown): unknown {
  if (!value || typeof value !== 'object' || !('photos' in value) || !Array.isArray(value.photos)) return value;
  if (value.photos.length > 4 || value.photos.every(photo => photo instanceof File)) return value;
  let total = 0;
  const photos: File[] = [];
  for (const photo of value.photos) {
    if (!(photo?.bytes instanceof ArrayBuffer) || typeof photo.name !== 'string'
      || typeof photo.type !== 'string' || !photo.type.startsWith('image/') || !Number.isFinite(photo.lastModified)) return null;
    total += photo.bytes.byteLength;
    if (total > MAX_PHOTO_BYTES) return null;
    photos.push(new File([photo.bytes], photo.name, { type: photo.type, lastModified: photo.lastModified }));
  }
  return { ...value, photos };
}

export async function readPetDraft(userId: string, status: PetStatus): Promise<PetDraft | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const key = `${userId}:${status}`;
      const request = store.get(key);
      let draft: PetDraft | null = null;
      request.onsuccess = () => {
        const restored = restorePhotos(request.result);
        if (isPetDraft(restored, userId, status)) draft = restored;
        else if (request.result !== undefined) store.delete(key);
      };
      transaction.oncomplete = () => resolve(draft);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function writePetDraft(
  userId: string, status: PetStatus, expectedRevision: string | null, draft: PetDraft | null,
): Promise<void> {
  if (draft && !isPetDraft(draft, userId, status)) throw new Error('Invalid draft');
  if (!draft?.photos.length) return persist(userId, status, expectedRevision, draft);
  if (!usePhotoBytes) {
    try {
      await persist(userId, status, expectedRevision, draft);
      return;
    } catch (error) {
      if (!(error instanceof DOMException) || !['UnknownError', 'DataCloneError'].includes(error.name)) throw error;
    }
  }
  // Read bytes before opening a new transaction. Recheck the same revision inside it.
  const photos = await Promise.all(draft.photos.map(async file => ({
    name: file.name, type: file.type, lastModified: file.lastModified, bytes: await file.arrayBuffer(),
  })));
  await persist(userId, status, expectedRevision, { ...draft, photos });
  usePhotoBytes = true;
}

/** Read/compare/write in one IndexedDB transaction prevents stale tabs restoring cleared drafts. */
async function persist(
  userId: string, status: PetStatus, expectedRevision: string | null, draft: StoredDraft | null,
): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const key = `${userId}:${status}`;
      const request = store.get(key);
      let failure: unknown;
      request.onsuccess = () => {
        if ((request.result?.revision ?? null) !== expectedRevision) {
          failure = new Error('DRAFT_CONFLICT');
          transaction.abort();
          return;
        }
        try {
          const write = draft ? store.put(draft, key) : store.delete(key);
          write.onerror = () => { failure = write.error; };
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(failure ?? transaction.error);
    });
  } finally {
    db.close();
  }
}
