import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import ListingsPage from '../../app/listings/ListingsPage';
import { rememberListingPosition } from '../../lib/listingPosition';

const mocks = vi.hoisted(() => ({
  fetchPets: vi.fn(), fetchPetMatches: vi.fn(), rankBySimilarity: vi.fn(),
  getImageEmbeddings: vi.fn(), getImageHash: vi.fn(), findSameListingPhotos: vi.fn(),
  prepareListingCover: vi.fn(), toast: vi.fn(),
}));
vi.mock('../../lib/petService', () => ({
  fetchPets: mocks.fetchPets, fetchPetMatches: mocks.fetchPetMatches, rankBySimilarity: mocks.rankBySimilarity,
}));
vi.mock('../../lib/similarity', () => ({ getImageEmbeddings: mocks.getImageEmbeddings, getImageHash: mocks.getImageHash }));
vi.mock('../../lib/listingPhotoMatch', () => ({
  findSameListingPhotos: mocks.findSameListingPhotos, prepareListingCover: mocks.prepareListingCover,
}));
vi.mock('../../lib/i18n', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('../../lib/listingService', () => ({ saveSearch: vi.fn() }));
vi.mock('../../components/Toast', () => ({ useToast: () => mocks.toast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../../components/NotifySubscribe', () => ({ default: () => null }));
vi.mock('../../components/VolunteerBadge', () => ({ default: () => null }));

function pet(id: string, name: string, similarity?: number) {
  return { id, name, similarity, status: 'lost', type: 'Нохой', photoURLs: [] };
}

function uploadPhoto() {
  fireEvent.change(screen.getByLabelText('listings_match_file_label'), {
    target: { files: [new File(['photo'], 'dog.jpg', { type: 'image/jpeg' })] },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/listings');
  mocks.fetchPets.mockResolvedValue({ pets: [pet('existing', 'Existing dog')], hasMore: true });
  mocks.prepareListingCover.mockResolvedValue({ fingerprints: new Set(['cover']), sources: [] });
  mocks.findSameListingPhotos.mockResolvedValue([]);
  mocks.getImageEmbeddings.mockResolvedValue([[0.1], [0.2]]);
  mocks.getImageHash.mockResolvedValue('hash');
});

it.each([{ result: [] }, { result: null }])('keeps regular cards and pagination when the photo has no matches ($result)', async ({ result }) => {
  mocks.fetchPetMatches.mockResolvedValue(result);
  mocks.rankBySimilarity.mockReturnValue([]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');

  uploadPhoto();

  await screen.findByText('listings_match_none_keep');
  expect(screen.getByText('Existing dog')).toBeVisible();
  expect(screen.queryByText('empty_no_posts_title')).not.toBeInTheDocument();
  mocks.fetchPets.mockResolvedValueOnce({ pets: [pet('next', 'Next dog')], hasMore: false });
  fireEvent.click(screen.getByRole('button', { name: 'load_more' }));
  await screen.findByText('Next dog');
  expect(mocks.fetchPets).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
});

it.each(['database', 'browser'])('labels strong and borderline photos, dropping weak results (%s)', async (source) => {
  const candidates = [pet('strong', 'Strong photo', 70), pet('borderline', 'Borderline photo', 38), pet('weak', 'Weak photo', 37)];
  mocks.fetchPetMatches.mockResolvedValue(source === 'database' ? candidates : null);
  mocks.rankBySimilarity.mockReturnValue(candidates);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');

  uploadPhoto();

  await screen.findByText('1 match_results_one');
  expect(screen.queryByText('Borderline photo')).not.toBeInTheDocument();
  const toggle = screen.getByRole('button', { name: 'listings_match_show_more (1)' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await screen.findByText('2 match_results');
  const review = screen.getByText('listings_match_review');
  const similar = screen.getByText('listings_card_similar_photo');
  expect(review).toBeVisible();
  expect(review.nextElementSibling).toContainElement(similar);
  expect(similar).toBeVisible();
  expect(screen.getByText('listings_card_slightly_similar_photo')).toBeVisible();
  expect(screen.queryByText('Weak photo')).not.toBeInTheDocument();
  expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'listings_match_show_less (1)' }));
  expect(screen.queryByText('Borderline photo')).not.toBeInTheDocument();
  expect(mocks.getImageEmbeddings).toHaveBeenCalledOnce();
  expect(mocks.fetchPetMatches).toHaveBeenCalledOnce();
});

it('shows every possible lead when no photo reaches the primary group', async () => {
  mocks.fetchPetMatches.mockResolvedValue([pet('a', 'First lead', 49), pet('b', 'Last lead', 38)]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');
  uploadPhoto();
  await screen.findByText('listings_match_only_weak (2)');
  expect(screen.getByText('First lead')).toBeVisible();
  expect(screen.getByText('Last lead')).toBeVisible();
  expect(screen.queryByRole('button', { name: /listings_match_show/ })).not.toBeInTheDocument();
  expect(screen.queryByText('Existing dog')).not.toBeInTheDocument();
});

it('keeps 50 visible, groups 49 after it and collapses again on a new photo or filter', async () => {
  mocks.fetchPetMatches.mockResolvedValue([pet('low', 'Extra result', 49), pet('main', 'Main result', 50)]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');
  uploadPhoto();
  const expand = () => screen.findByRole('button', { name: 'listings_match_show_more (1)' });
  fireEvent.click(await expand());
  const main = screen.getByText('Main result');
  expect(main.compareDocumentPosition(screen.getByText('Extra result')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  uploadPhoto();
  await expand();
  expect(screen.queryByText('Extra result')).not.toBeInTheDocument();
  fireEvent.click(await expand());
  fireEvent.change(screen.getByLabelText('listings_status_label'), { target: { value: 'lost' } });
  await expand();
  expect(screen.queryByText('Extra result')).not.toBeInTheDocument();
  expect(mocks.getImageEmbeddings).toHaveBeenCalledTimes(2);
  expect(mocks.fetchPetMatches).toHaveBeenCalledTimes(3);
});

it('restores the loaded listings when a successful photo search is cleared', async () => {
  mocks.fetchPetMatches.mockResolvedValue([pet('match', 'Matching dog', 70)]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');

  uploadPhoto();
  await screen.findByText('Matching dog');
  expect(screen.queryByText('Existing dog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'listings_match_clear' }));

  expect(screen.getByText('Existing dog')).toBeVisible();
  expect(screen.getByRole('button', { name: 'load_more' })).toBeVisible();
  expect(mocks.fetchPets).toHaveBeenCalledOnce();
});

it('reuses the photo analysis with the new filter and ignores the previous response', async () => {
  let finish!: (value: ReturnType<typeof pet>[]) => void;
  mocks.fetchPetMatches
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce([pet('updated', 'Filtered photo', 70)]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');
  uploadPhoto();
  await waitFor(() => expect(mocks.fetchPetMatches).toHaveBeenCalledOnce());

  fireEvent.change(screen.getByLabelText('listings_status_label'), { target: { value: 'lost' } });

  expect(screen.getByText('listings_match_searching', { selector: '[role="status"]' })).toBeVisible();
  expect(mocks.fetchPetMatches.mock.calls[0][0].signal.aborted).toBe(true);
  await screen.findByText('Filtered photo');
  await act(async () => finish([pet('stale', 'Stale result', 70)]));

  expect(screen.getByText('Filtered photo')).toBeVisible();
  expect(screen.queryByText('Stale result')).not.toBeInTheDocument();
  expect(mocks.findSameListingPhotos).toHaveBeenCalledTimes(2);
  expect(mocks.findSameListingPhotos.mock.calls[1][0]).toBe(mocks.findSameListingPhotos.mock.calls[0][0]);
  expect(mocks.findSameListingPhotos.mock.calls[1][2]).toMatchObject({ status: 'lost' });
  expect(mocks.fetchPetMatches).toHaveBeenLastCalledWith(expect.objectContaining({
    status: 'lost', embeddings: [[0.1], [0.2]], imageHash: 'hash',
  }));
  expect(mocks.prepareListingCover).toHaveBeenCalledOnce();
  expect(mocks.getImageEmbeddings).toHaveBeenCalledOnce();
  expect(mocks.getImageHash).toHaveBeenCalledOnce();
});

it('shows a matching cover from outside the loaded page before running the model', async () => {
  mocks.findSameListingPhotos.mockResolvedValue([pet('same', 'Matching cover photo')]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');

  uploadPhoto();

  await screen.findByText('match_same_photo');
  expect(screen.getByText('listings_card_same_photo')).toBeVisible();
  expect(screen.getByText('Matching cover photo')).toBeVisible();
  expect(screen.queryByText('Existing dog')).not.toBeInTheDocument();
  expect(mocks.getImageEmbeddings).not.toHaveBeenCalled();
  expect(mocks.fetchPetMatches).not.toHaveBeenCalled();

  mocks.findSameListingPhotos.mockResolvedValueOnce([pet('district', 'Cover in selected district')]);
  fireEvent.change(screen.getByLabelText('listings_district_label'), { target: { value: 'Сонгинохайрхан' } });
  expect(screen.queryByText('Matching cover photo')).not.toBeInTheDocument();
  await screen.findByText('Cover in selected district');
  expect(mocks.findSameListingPhotos.mock.calls[1][2]).toMatchObject({ district: 'Сонгинохайрхан' });
  expect(mocks.prepareListingCover).toHaveBeenCalledOnce();
  expect(mocks.getImageEmbeddings).not.toHaveBeenCalled();
});

it('keeps the current page visible and retries the failed next page', async () => {
  render(<ListingsPage />);
  await screen.findByText('Existing dog');
  mocks.fetchPets.mockRejectedValueOnce(new Error('Page unavailable'));
  fireEvent.click(screen.getByRole('button', { name: 'load_more' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('listings_more_error');
  expect(screen.getByText('Existing dog')).toBeVisible();
  mocks.fetchPets.mockResolvedValueOnce({ pets: [pet('next', 'Next dog')], hasMore: false });
  fireEvent.click(screen.getByRole('button', { name: 'err_retry' }));
  await screen.findByText('Next dog');
  expect(screen.getByText('Existing dog')).toBeVisible();
  expect(mocks.fetchPets.mock.calls.map(([filters]) => filters.page)).toEqual([0, 1, 1]);
});

it('keeps restored pages available and retries from the first missing page', async () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  rememberListingPosition('/listings', 'third', 2);
  mocks.fetchPets
    .mockResolvedValueOnce({ pets: [pet('first', 'First page dog')], hasMore: true })
    .mockResolvedValueOnce({ pets: [pet('second', 'Second page dog')], hasMore: true })
    .mockRejectedValueOnce(new Error('Page unavailable'))
    .mockResolvedValueOnce({ pets: [pet('third', 'Third page dog')], hasMore: false });
  render(<ListingsPage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('listings_more_error');
  expect(screen.getByText('First page dog')).toBeVisible();
  expect(screen.getByText('Second page dog')).toBeVisible();
  expect(scrollTo).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'err_retry' }));
  await screen.findByText('Third page dog');
  expect(mocks.fetchPets.mock.calls.map(([filters]) => filters.page)).toEqual([0, 1, 2, 2]);
  await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: window.scrollY, behavior: 'instant' }));
  scrollTo.mockRestore();
});

it('passes the typed query to both exact and similar photo matching', async () => {
  window.history.replaceState(null, '', '/listings?q=Lucky');
  mocks.fetchPetMatches.mockResolvedValue([]);
  render(<ListingsPage />);
  await screen.findByText('Existing dog');
  uploadPhoto();

  await waitFor(() => expect(mocks.fetchPetMatches).toHaveBeenCalledWith(expect.objectContaining({ search: 'Lucky' })));
  expect(mocks.findSameListingPhotos.mock.calls[0][2]).toMatchObject({ search: 'Lucky' });
});

it('shows loading immediately instead of displaying the previous filter’s cards', async () => {
  mocks.fetchPets
    .mockResolvedValueOnce({ pets: [pet('lost', 'Lost example')], hasMore: false })
    .mockResolvedValueOnce({ pets: [pet('found', 'Found example')], hasMore: false });
  render(<ListingsPage />);
  await screen.findByText('Lost example');

  fireEvent.change(screen.getByLabelText('listings_status_label'), { target: { value: 'found' } });

  expect(screen.queryByText('Lost example')).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'listings_results_region' })).toHaveAttribute('aria-busy', 'true');
  expect(mocks.fetchPets).toHaveBeenCalledOnce();
  await screen.findByText('Found example');
  expect(screen.getByRole('region', { name: 'listings_results_region' })).toHaveAttribute('aria-busy', 'false');
  expect(screen.getByText('1 results_count_one', { selector: '[role="status"]' })).toBeInTheDocument();
});

it('does not display a previous search error while a different query is loading', async () => {
  mocks.fetchPets
    .mockRejectedValueOnce(new Error('Previous search failed'))
    .mockResolvedValueOnce({ pets: [pet('found', 'Found example')], hasMore: false });
  render(<ListingsPage />);
  const error = await screen.findByRole('alert');
  expect(error).toHaveTextContent('listings_load_failed');
  expect(error).toHaveTextContent('report_try_connection');
  expect(error).not.toHaveTextContent('Previous search failed');

  fireEvent.change(screen.getByLabelText('listings_status_label'), { target: { value: 'found' } });

  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByText('listings_loading')).toBeInTheDocument();
  await screen.findByText('Found example');
});
