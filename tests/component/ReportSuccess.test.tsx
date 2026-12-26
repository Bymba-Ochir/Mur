import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
const fetchPetById = vi.hoisted(() => vi.fn());
vi.mock('../../lib/petService', () => ({ fetchPetById }));
vi.mock('../../components/NotifySubscribe', () => ({ default: ({ district }: { district: string }) => <button>alerts {district}</button> }));
vi.mock('../../components/AccountAlerts', () => ({ default: ({ action }: { action: string }) => <button>{action}</button> }));
import ReportSuccess from '../../components/ReportSuccess';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const mount = (status: 'lost' | 'found', onAddAnother = vi.fn()) => {
  render(<LanguageProvider><ReportSuccess petId="one" status={status} onAddAnother={onAddAnother} /></LanguageProvider>);
  return onAddAnother;
};
afterEach(() => { vi.clearAllMocks(); });

it('gives three steps in order and starts at the result', async () => {
  fetchPetById.mockResolvedValue({ id: 'one', status: 'lost', name: 'Бамбар', type: 'Нохой', district: 'Налайх', photoURL: null, photoURLs: [], resolved: false });
  const addAnother = mount('lost');
  expect(screen.getByRole('heading', { name: mn.report_published })).toHaveFocus();
  const steps = screen.getAllByRole('listitem');
  expect(steps.map(step => within(step).getByRole('heading').textContent)).toEqual([mn.success_share_title, mn.success_poster_title, mn.success_alerts_title]);
  expect(within(steps[0]).getByRole('link', { name: mn.share_fb })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('/pets/one')));
  expect(await within(steps[1]).findByRole('button', { name: 'QR кодтой постер хийх' })).toBeVisible();
  expect(within(steps[2]).getByRole('link', { name: mn.success_alerts_link })).toHaveAttribute('href', '/notifications');
  expect(within(steps[2]).getAllByRole('button').map(button => button.textContent)).toEqual(['alerts_action_lost', 'alerts Налайх']);
  expect(screen.getByRole('link', { name: mn.report_view_post })).toHaveAttribute('href', '/pets/one');
  fireEvent.click(screen.getByRole('button', { name: mn.add_another }));
  expect(addAnother).toHaveBeenCalledTimes(1);
});

it('still offers sharing when the saved listing cannot be loaded', async () => {
  fetchPetById.mockRejectedValue(new Error('offline'));
  mount('found');
  await waitFor(() => expect(fetchPetById).toHaveBeenCalledWith('one'));
  expect(screen.getByText(mn.success_poster_later)).toBeVisible();
  expect(screen.getByText(mn.success_poster_text_found)).toBeVisible();
  expect(screen.getByRole('link', { name: mn.share_fb })).toBeVisible();
  // Turning alerts on does not depend on the listing either, and a finder waits for the owner.
  expect(screen.getByRole('button', { name: 'alerts_action_found' })).toBeVisible();
});
