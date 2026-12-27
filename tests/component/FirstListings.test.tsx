import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ListingsPage from '../../app/listings/ListingsPage';
import type { FirstListings } from '../../lib/firstListings';

const mocks = vi.hoisted(() => ({ fetchPets: vi.fn() }));
vi.mock('../../lib/petService', () => ({ fetchPets: mocks.fetchPets, fetchPetMatches: vi.fn(), rankBySimilarity: vi.fn() }));
vi.mock('../../lib/i18n', () => ({ useLanguage: () => ({ t: (key: string) => key, lang: 'mn' }) }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../lib/listingService', () => ({ saveSearch: vi.fn() }));
vi.mock('../../components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../components/NotifySubscribe', () => ({ default: () => null }));
vi.mock('../../components/VolunteerBadge', () => ({ default: () => null }));

const card = (id: string, name: string, phone: string) => ({ id, name, phone, status: 'lost', type: 'Нохой', photoURLs: [], createdBy: 'owner' });
const first = (hasMore = false) => ({ pets: [card('one', 'Бамбар', '99****00')], hasMore }) as unknown as FirstListings;

beforeEach(() => {
  mocks.fetchPets.mockReset();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/listings');
});

it('shows the server cards at once and reveals the full number when it arrives', async () => {
  let arrive = (_: unknown) => {};
  mocks.fetchPets.mockReturnValue(new Promise(done => { arrive = done; }));
  render(<ListingsPage first={first(true)} />);
  expect(screen.getByText('Бамбар')).toBeVisible();
  expect(screen.getByRole('button', { name: 'load_more' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'listings_card_show_phone' }));
  expect(screen.queryByRole('link', { name: /listings_card_call/ })).toBeNull();
  await waitFor(() => expect(mocks.fetchPets).toHaveBeenCalledTimes(1));
  await act(async () => arrive({ pets: [card('one', 'Бамбар', '99001100')], hasMore: true }));
  expect(screen.getByRole('link', { name: /listings_card_call/ })).toHaveAttribute('href', 'tel:99001100');
  expect(screen.getByRole('button', { name: 'load_more' })).toBeEnabled();
});

it('does not show the server cards for a different filter', async () => {
  window.history.replaceState(null, '', '/listings?status=found');
  mocks.fetchPets.mockResolvedValue({ pets: [card('two', 'Мишээл', '')], hasMore: false });
  render(<ListingsPage serverQuery="?status=lost" first={first()} />);
  expect(screen.queryByText('Бамбар')).toBeNull();
  expect(await screen.findByText('Мишээл')).toBeVisible();
});

it('offers the next step beside one or two listings, not beside a full row', async () => {
  mocks.fetchPets.mockResolvedValue({ pets: ['a', 'b'].map(id => card(id, id, '')), hasMore: false });
  const { unmount } = render(<ListingsPage />);
  expect(await screen.findByText('listings_invite_title')).toBeInTheDocument();
  unmount();
  mocks.fetchPets.mockResolvedValue({ pets: ['a', 'b', 'c'].map(id => card(id, id, '')), hasMore: false });
  render(<ListingsPage />);
  await screen.findByText('c');
  expect(screen.queryByText('listings_invite_title')).toBeNull();
});
