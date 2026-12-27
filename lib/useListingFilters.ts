'use client';
import { useSyncExternalStore } from 'react';
import { isSeenVisit, listingFilterPath, parseListingFilters } from './listingFilters';

export { isSeenVisit, listingFilterPath, parseListingFilters };
const EVENT = 'mur:listing-filters';
function subscribe(callback: () => void) {
  window.addEventListener('popstate', callback);
  window.addEventListener(EVENT, callback);
  return () => { window.removeEventListener('popstate', callback); window.removeEventListener(EVENT, callback); };
}
/** `serverQuery` is the address the server drew the page for, so the first render matches its HTML. */
export function useListingFilters(serverQuery = '') {
  const query = useSyncExternalStore(subscribe, () => window.location.search, () => serverQuery);
  function update(values: Record<string, string>) {
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value); else params.delete(key);
    }
    const search = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${search ? '?' + search : ''}`);
    window.dispatchEvent(new Event(EVENT));
  }
  return { ...parseListingFilters(query), query,
    setGender: (gender: string) => update({ gender }),
    setStatus: (status: string) => update({ status }),
    setType: (type: string) => update({ type }),
    setDistrict: (district: string) => update({ district }),
    setSearch: (search: string) => update({ q: search.slice(0, 100) }),
    clearPetFilters: () => update({ status: '', type: '', district: '', q: '' }),
    clearAdoptionFilters: () => update({ type: '', gender: '', district: '', q: '' }),
  };
}

export function listingReturnPath(query: string, route: '/listings' | '/adoptions') {
  const candidate = new URLSearchParams(query).get('returnTo');
  if (!candidate || (candidate !== route && !candidate.startsWith(route + '?'))) return route;
  return listingFilterPath(route, candidate.slice(route.length));
}
export function useListingReturnPath(route: '/listings' | '/adoptions') {
  const query = useSyncExternalStore(subscribe, () => window.location.search, () => '');
  return listingReturnPath(query, route);
}
