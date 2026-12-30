import { fetchPets } from './petService';
import { parseListingFilters } from './listingFilters';
import { maskPhone } from './utils';
import type { Pet } from './types';

export type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;
export type FirstListings = { pets: Pet[]; hasMore: boolean };

/** A slow database must not hold the page back: the browser asks again anyway. */
const WAIT_MS = 1200;

function inTime<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<null>(done => { timer = setTimeout(() => done(null), WAIT_MS); });
  return Promise.race([work.catch(() => null), late]).finally(() => clearTimeout(timer));
}

/** The same text the browser has in `location.search`. */
export async function searchString(searchParams: PageSearchParams): Promise<string> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  return params.size ? `?${params}` : '';
}

/** Page source is easy to harvest, so it carries only what a card shows: no full phone number, place or position. */
function forCard(pet: Pet): Pet {
  return { ...pet, phone: maskPhone(pet.phone), place: '', reward: null, lat: null, lng: null, embedding: null };
}

export async function firstListings(query: string): Promise<FirstListings | null> {
  const { status, type, district, search } = parseListingFilters(query);
  const result = await inTime(fetchPets({
    status: status || undefined, type: type || undefined, district: district || undefined, search: search || undefined,
  }));
  return result ? { pets: result.pets.map(forCard), hasMore: result.hasMore } : null;
}

const LATEST = 3;

/** The newest listings for a page without any of its own. Fewer than a full row only repeats what the home page shows. */
export async function latestListings(): Promise<Pet[]> {
  const result = await inTime(fetchPets({ pageSize: LATEST }));
  // The number is a step away on the listing itself; here the card leads there.
  return result?.pets.length === LATEST ? result.pets.map(pet => ({ ...forCard(pet), phone: '' })) : [];
}

export async function nothingPosted(read: () => Promise<unknown[]>): Promise<boolean> {
  return (await inTime(read()))?.length === 0;
}
