import { isIdempotencyKey } from './idempotency';
import { listingFilterPath } from './useListingFilters';
import type { PetStatus } from './types';

const GOOGLE_KEY = 'mur-google-return-path';
const EMAIL_KEY = 'mur-email-return-path';
const EMAIL_RETURN_LIFETIME = 60 * 60 * 1000;
const REPORT_CLAIM_KEY = 'mur-guest-report-claim';
const REPORT_CLAIM_LIFETIME = 60 * 60 * 1000;

/**
 * Marks that sign-in started on a report form, so that the account may receive what was typed there.
 * An email link can open in another tab, therefore this cannot be limited to one tab.
 */
export function rememberGuestReportClaim() {
  const { pathname } = window.location;
  const status: PetStatus | null = pathname === '/report-lost' ? 'lost' : pathname === '/report-found' ? 'found' : null;
  // A retry from the callback belongs to the original sign-in attempt.
  if (pathname === '/auth/complete') return;
  // Sign-in started elsewhere, perhaps by someone else on this device.
  if (!status) { clearGuestReportClaim(); return; }
  try { window.localStorage.setItem(REPORT_CLAIM_KEY, JSON.stringify({ status, expiresAt: Date.now() + REPORT_CLAIM_LIFETIME })); }
  catch { /* The draft stays in the signed-out form. */ }
}

export function hasGuestReportClaim(status: PetStatus) {
  try {
    const claim = JSON.parse(window.localStorage.getItem(REPORT_CLAIM_KEY) ?? 'null');
    return claim?.status === status && typeof claim.expiresAt === 'number' && claim.expiresAt > Date.now();
  } catch { return false; }
}

export function clearGuestReportClaim() {
  try { window.localStorage.removeItem(REPORT_CLAIM_KEY); } catch { /* It expires within an hour. */ }
}

export function authReturnPath(pathname: string, search = '') {
  if (pathname === '/listings') return listingFilterPath(pathname, search);
  if (pathname !== '/report-lost' && pathname !== '/report-found') return '/';
  const petId = new URLSearchParams(search).get('myPetId');
  return pathname === '/report-lost' && isIdempotencyKey(petId)
    ? pathname + '?' + new URLSearchParams({ myPetId: petId })
    : pathname;
}

export function rememberGoogleReturnPath() {
  const { pathname, search } = window.location;
  // A retry from the callback belongs to the original sign-in attempt.
  if (pathname === '/auth/complete') return;
  try { window.sessionStorage.setItem(GOOGLE_KEY, authReturnPath(pathname, search)); }
  catch { /* The callback can still return home if storage is unavailable. */ }
}

export function rememberEmailReturnPath() {
  const { pathname, search } = window.location;
  const path = authReturnPath(pathname, search);
  if (path === '/') return false;
  try {
    // A magic link can open in a different tab on the same device.
    window.localStorage.setItem(EMAIL_KEY, JSON.stringify({ path, expiresAt: Date.now() + EMAIL_RETURN_LIFETIME }));
    return true;
  } catch { return false; }
}

export function consumeAuthReturnPath() {
  try {
    const stored = window.sessionStorage.getItem(GOOGLE_KEY);
    if (stored !== null) {
      window.sessionStorage.removeItem(GOOGLE_KEY);
      const [pathname, search] = stored.split('?', 2);
      return authReturnPath(pathname, search);
    }
  } catch { /* Email return paths are stored separately. */ }

  try {
    const stored = window.localStorage.getItem(EMAIL_KEY);
    window.localStorage.removeItem(EMAIL_KEY);
    if (stored) {
      const { path, expiresAt } = JSON.parse(stored);
      if (typeof path === 'string' && typeof expiresAt === 'number' && expiresAt > Date.now()) {
        const [pathname, search] = path.split('?', 2);
        return authReturnPath(pathname, search);
      }
    }
  } catch { /* A missing or invalid saved path falls back to home. */ }
  return '/';
}
