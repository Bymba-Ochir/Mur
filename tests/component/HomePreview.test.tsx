import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import HomePreview from '../../components/HomePreview';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const fetchLatestPet = vi.hoisted(() => vi.fn());
vi.mock('../../lib/petService', () => ({ fetchLatestPet }));

const pet = {
  id: 'demo-id', status: 'lost', name: 'Бамбар', type: 'Нохой', color: 'шаргал',
  district: 'Баянзүрх', photoURL: null, createdAt: '2026-12-20T00:00:00.000Z',
};
const show = () => render(<LanguageProvider><HomePreview /></LanguageProvider>);

beforeEach(() => { fetchLatestPet.mockReset(); });

it('shows the newest listing instead of the example', async () => {
  fetchLatestPet.mockResolvedValue(pet);
  show();
  expect(screen.queryByText(mn.hero_preview_label)).toBeNull();
  expect(await screen.findByRole('link', { name: 'Бамбар' })).toHaveAttribute('href', '/pets/demo-id');
  expect(screen.getByText(mn.hero_latest_label)).toBeVisible();
  expect(screen.getByText('Алдсан · Нохой')).toBeVisible();
  expect(screen.getByText('шаргал')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Би харсан: Бамбар' })).toHaveAttribute('href', '/pets/demo-id#sighting-form');
  expect(screen.queryByText(mn.hero_preview_label)).toBeNull();
});

it('shows the photo sent with the page until the listing arrives', async () => {
  let arrive = (_: unknown) => {};
  fetchLatestPet.mockReturnValue(new Promise(done => { arrive = done; }));
  render(<LanguageProvider><HomePreview firstPhoto={<span data-testid="first-photo" />} /></LanguageProvider>);
  expect(screen.getByTestId('first-photo')).toBeInTheDocument();
  arrive(pet);
  expect(await screen.findByRole('link', { name: 'Бамбар' })).toBeVisible();
  expect(screen.queryByTestId('first-photo')).toBeNull();
});

it('names an unnamed found animal by its type', async () => {
  fetchLatestPet.mockResolvedValue({ ...pet, name: '', status: 'found', type: 'Муур' });
  show();
  expect(await screen.findByRole('link', { name: 'Муур' })).toBeVisible();
  expect(screen.getByText('Олдсон · Муур')).toBeVisible();
  // Nobody is looking for sightings of an animal that is already safe.
  expect(screen.queryByRole('link', { name: /Би харсан/ })).toBeNull();
});

it.each([
  ['there is no listing', () => fetchLatestPet.mockResolvedValue(null)],
  ['the request fails', () => fetchLatestPet.mockRejectedValue(new Error('offline'))],
])('keeps the labelled example when %s', async (_reason, arrange) => {
  arrange();
  show();
  expect(await screen.findByText(mn.hero_preview_label)).toBeVisible();
  expect(screen.queryByRole('link')).toBeNull();
});
