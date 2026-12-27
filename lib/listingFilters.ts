import { DISTRICTS } from './districts';
import type { District } from './districts';
import type { AdoptionGender, PetStatus, PetType } from './types';

export function parseListingFilters(query: string) {
  const params = new URLSearchParams(query);
  const status = params.get('status') ?? '';
  const type = params.get('type') ?? '';
  const district = params.get('district') ?? '';
  return {
    status: (['lost', 'found'].includes(status) ? status : '') as PetStatus | '',
    type: (['Нохой', 'Муур', 'Бусад'].includes(type) ? type : '') as PetType | '',
    district: (DISTRICTS.includes(district as District) ? district : '') as District | '',
    gender: (['Эрэгтэй', 'Эмэгтэй', 'Тодорхойгүй'].includes(params.get('gender') ?? '') ? params.get('gender') : '') as AdoptionGender | '',
    search: (params.get('q') ?? '').slice(0, 100),
  };
}

/** `seen=1`: the visitor saw an animal and wants to tell its owner. */
export function isSeenVisit(query: string) {
  return new URLSearchParams(query).get('seen') === '1';
}

export function listingFilterPath(route: '/listings' | '/adoptions', query: string) {
  const parsed = parseListingFilters(query);
  const params = new URLSearchParams();
  if (parsed.status && route === '/listings') params.set('status', parsed.status);
  if (parsed.type) params.set('type', parsed.type);
  if (parsed.district) params.set('district', parsed.district);
  if (parsed.gender && route === '/adoptions') params.set('gender', parsed.gender);
  if (parsed.search) params.set('q', parsed.search);
  if (route === '/listings' && isSeenVisit(query)) params.set('seen', '1');
  return route + (params.size ? '?' + params.toString() : '');
}
