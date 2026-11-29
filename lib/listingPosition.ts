const STORAGE_KEY = 'mur-listings-position';
const HISTORY_KEY = 'murListingPosition';
const LIFETIME = 30 * 60 * 1000;

type ListingPosition = { path: string; petId: string; page: number; scroll: number; savedAt: number; returning?: boolean };

export function rememberListingPosition(path: string, petId: string, page: number) {
  const position: ListingPosition = { path, petId, page, scroll: window.scrollY, savedAt: Date.now() };
  // Browser Back restores this history entry. The detail link uses the session copy.
  window.history.replaceState({ ...window.history.state, [HISTORY_KEY]: position }, '');
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(position)); } catch { /* Storage can be disabled. */ }
}

function readStoredPosition(): ListingPosition | null {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null'); } catch { return null; }
}

export function prepareListingReturn(path: string, petId: string) {
  const saved = readStoredPosition();
  if (saved?.path !== path || saved.petId !== petId) return;
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, returning: true })); } catch { /* Storage can be disabled. */ }
}

export function takeListingReturnPosition(path: string): Pick<ListingPosition, 'page' | 'scroll'> | null {
  const state = window.history.state;
  const historyPosition = state?.[HISTORY_KEY] as ListingPosition | undefined;
  if (historyPosition) {
    const nextState = { ...state };
    delete nextState[HISTORY_KEY];
    window.history.replaceState(nextState, '');
  }
  const stored = readStoredPosition();
  const saved = historyPosition?.path === path ? historyPosition : stored?.returning && stored.path === path ? stored : null;
  if (!saved) return null;
  if (stored?.savedAt === saved.savedAt) {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* Storage can be disabled. */ }
  }
  if (!Number.isSafeInteger(saved.page) || saved.page < 0 || !Number.isFinite(saved.scroll) || saved.scroll < 0
    || !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt >= LIFETIME) return null;
  return { page: Math.min(saved.page, 100), scroll: saved.scroll };
}
