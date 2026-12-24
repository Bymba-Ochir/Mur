import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SightingFeed } from '../../lib/useSightingFeed';

const mocks = vi.hoisted(() => ({ send: vi.fn(), toast: vi.fn() }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock('../../lib/sightingService', () => ({ createGuestSighting: mocks.send, createSighting: vi.fn() }));
vi.mock('../../components/Toast', () => ({ useToast: () => mocks.toast }));
vi.mock('../../components/LocationMap', () => ({ default: ({ onPick }: { onPick: (point: { lat: number; lng: number }) => void }) =>
  <button type="button" onClick={() => onPick({ lat: 47.9, lng: 106.9 })}>map</button> }));
vi.mock('../../components/GuestSightingChallenge', () => ({ default: ({ onToken }: { onToken: (token: string) => void }) =>
  <button type="button" onClick={() => onToken('token')}>verify</button> }));
import SightingsList from '../../components/SightingsList';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const feed = { sightings: [], load: vi.fn(), loadMore: vi.fn(), loadError: null, hasMore: false, loadingMore: false } as unknown as SightingFeed;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const sent = () => mocks.send.mock.calls.at(-1)![1];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.send.mockResolvedValue(undefined);
  render(<LanguageProvider><SightingsList petId="pet" resolved={false} guestSiteKey="key" feed={feed} onShowOnMap={vi.fn()} /></LanguageProvider>);
  click(mn.sightings_add);
  click('verify');
});
afterEach(cleanup);

it('asks for a place, photo or note, even when a time is chosen', async () => {
  click(mn.sightings_time_now);
  click(mn.guest_sighting_submit);
  expect(await screen.findByRole('alert')).toHaveTextContent(mn.sightings_need_detail);
  expect(mocks.send).not.toHaveBeenCalled();
});

it('sends a point on the map without any typing', async () => {
  click(mn.sightings_map_pick);
  click('map');
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  expect(sent()).toMatchObject({ message: mn.sightings_note_default, lat: 47.9, lng: 106.9, sightedAt: null });
});

it('writes "today" as words because the exact time is unknown', async () => {
  fireEvent.change(screen.getByLabelText(mn.sightings_place_or), { target: { value: 'Цэцэрлэг' } });
  fireEvent.change(screen.getByLabelText(mn.sightings_note_label), { target: { value: 'Зүүн тийш явсан' } });
  click(mn.sightings_time_today);
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  expect(sent()).toMatchObject({ message: 'Зүүн тийш явсан\n' + mn.sightings_note_today, place: 'Цэцэрлэг', sightedAt: null });
});

it('stores one hour ago and keeps the same key for a retry', async () => {
  fireEvent.change(screen.getByLabelText(mn.sightings_place_or), { target: { value: 'Цэцэрлэг' } });
  click(mn.sightings_time_hour);
  mocks.send.mockRejectedValueOnce(new Error('offline'));
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  const minutes = (Date.now() - Date.parse(sent().sightedAt)) / 60_000;
  expect(minutes).toBeGreaterThanOrEqual(60);
  expect(minutes).toBeLessThan(62);
  click('verify');
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(2));
  // The same report keeps its key, so a retry cannot create a second one.
  expect(mocks.send.mock.calls[1][2]).toBe(mocks.send.mock.calls[0][2]);
});

it('keeps "just now" behind the server clock', async () => {
  fireEvent.change(screen.getByLabelText(mn.sightings_place_or), { target: { value: 'Цэцэрлэг' } });
  click(mn.sightings_time_now);
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  const minutes = (Date.now() - Date.parse(sent().sightedAt)) / 60_000;
  expect(minutes).toBeGreaterThanOrEqual(2);
  expect(minutes).toBeLessThan(4);
});

it('clears the time when the chosen answer is tapped again', async () => {
  fireEvent.change(screen.getByLabelText(mn.sightings_place_or), { target: { value: 'Цэцэрлэг' } });
  click(mn.sightings_time_now);
  click(mn.sightings_time_now);
  click(mn.guest_sighting_submit);
  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  expect(sent().sightedAt).toBeNull();
});
