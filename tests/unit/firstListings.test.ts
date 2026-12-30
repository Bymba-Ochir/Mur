import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { firstListings, latestListings, nothingPosted, searchString } from '../../lib/firstListings';
import { maskPhone } from '../../lib/utils';

const fetchPets = vi.hoisted(() => vi.fn());
vi.mock('../../lib/petService', () => ({ fetchPets }));

const pet = {
  id: 'demo', status: 'lost', name: 'Бамбар', type: 'Нохой', breed: '', color: 'шаргал', place: '3-р хороо', district: 'Баянзүрх',
  phone: '99001100', phoneHidden: false, hasReward: true, reward: 50000, photoURL: null, photoURLs: [], embedding: [0.1, 0.2],
  lat: 47.9, lng: 106.9, resolved: false, createdBy: 'owner', createdAt: '2026-12-20T00:00:00.000Z',
};

beforeEach(() => { fetchPets.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

it('sends only what a card shows', async () => {
  fetchPets.mockResolvedValue({ pets: [pet], hasMore: true });
  const first = await firstListings('');
  expect(first).toMatchObject({ hasMore: true, pets: [{ id: 'demo', name: 'Бамбар', phone: '99****00', place: '', reward: null, lat: null, lng: null, embedding: null }] });
  expect(JSON.stringify(first)).not.toContain('99001100');
});

it('reads the filters from the address and ignores unknown values', async () => {
  fetchPets.mockResolvedValue({ pets: [pet], hasMore: false });
  await firstListings(await searchString(Promise.resolve({ status: 'lost', type: 'x', district: ['Хан-Уул', 'Баянгол'], q: 'шар' })));
  expect(fetchPets).toHaveBeenCalledWith({ status: 'lost', type: undefined, district: 'Хан-Уул', search: 'шар' });
  expect(await searchString(Promise.resolve({}))).toBe('');
});

it('leaves the work to the browser when the database fails or is late', async () => {
  fetchPets.mockRejectedValueOnce(new Error('offline'));
  expect(await firstListings('')).toBeNull();
  vi.useFakeTimers();
  fetchPets.mockReturnValueOnce(new Promise(() => {}));
  const late = firstListings('');
  await vi.advanceTimersByTimeAsync(1500);
  expect(await late).toBeNull();
});

it('says at once that a search found nothing', async () => {
  fetchPets.mockResolvedValue({ pets: [], hasMore: false });
  expect(await firstListings('?q=zzz')).toEqual({ pets: [], hasMore: false });
});

it('calls a section empty only when the database says so', async () => {
  expect(await nothingPosted(async () => [])).toBe(true);
  expect(await nothingPosted(async () => [1])).toBe(false);
  expect(await nothingPosted(async () => { throw new Error('offline'); })).toBe(false);
});

it('offers the latest listings only as a full row and without a phone number', async () => {
  fetchPets.mockResolvedValue({ pets: [pet, pet], hasMore: false });
  expect(await latestListings()).toEqual([]);
  fetchPets.mockResolvedValue({ pets: [pet, pet, pet], hasMore: true });
  const latest = await latestListings();
  expect(latest).toHaveLength(3);
  expect(latest[0]).toMatchObject({ name: 'Бамбар', phone: '', place: '', lat: null });
  fetchPets.mockRejectedValue(new Error('offline'));
  expect(await latestListings()).toEqual([]);
});

it('keeps an already masked number as it is', () => { expect(maskPhone('99****00')).toBe('99****00'); });
