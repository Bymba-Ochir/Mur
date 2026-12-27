import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
const draft = vi.hoisted(() => ({ phase: 'editing', saveNow: vi.fn() }));
const auth = vi.hoisted(() => ({ user: null, loading: false }));
const usePetDraft = vi.hoisted(() => vi.fn());
vi.mock('../../lib/useAuth', () => ({ useAuth: () => auth }));
vi.mock('../../lib/usePetDraft', () => ({ usePetDraft: (...values: unknown[]) => { usePetDraft(...values); return draft; } }));
vi.mock('../../components/Toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../../components/LocationMap', () => ({ default: () => null }));
vi.mock('../../components/PetPreviewCard', () => ({ default: () => null }));
vi.mock('../../components/BreedSelect', () => ({ default: () => null }));
vi.mock('../../components/LoginModal', () => ({ default: ({ description }: { description: string }) => <div role="dialog">{description}</div> }));
const createPetReport = vi.hoisted(() => vi.fn());
const findSimilarOwnReport = vi.hoisted(() => vi.fn());
vi.mock('../../lib/petService', () => ({ createPetReport, findSimilarOwnReport }));
import PetForm from '../../components/PetForm';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const mount = (status: 'lost' | 'found') => render(<LanguageProvider><PetForm status={status} /></LanguageProvider>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const userAgent = navigator.userAgent;
afterEach(() => {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
  window.history.replaceState(null, '', '/');
  vi.clearAllMocks();
});

describe.each(['lost', 'found'] as const)('%s report while signed out', status => {
  it.each([[true, mn.report_guest_login], [false, mn.report_guest_login_unsaved]])('is filled first and asks to sign in only to publish (saved: %s)', async (saved, message) => {
    draft.saveNow.mockResolvedValue(saved);
    mount(status);
    expect(screen.getByText(mn.report_guest_note)).toBeVisible();
    expect(screen.queryByText(mn.form_mypet_title)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: mn.type_dog }));
    fireEvent.change(screen.getByLabelText(mn.color_label), { target: { value: 'Шаргал' } });
    click(mn.form_next_plain);
    fireEvent.change(screen.getByLabelText(mn.district_label), { target: { value: 'Налайх' } });
    fireEvent.change(document.querySelector('#pet-place')!, { target: { value: 'Туршилтын талбай' } });
    click(mn.form_next_plain);
    // Missing details are reported before the person is sent to sign in.
    fireEvent.submit(document.querySelector('form')!);
    expect(screen.getByText(mn.form_phone_invalid)).toBeVisible();
    expect(draft.saveNow).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('#pet-phone-hidden')!);
    click(mn.report_guest_publish);
    expect(await screen.findByRole('dialog')).toHaveTextContent(message);
    expect(findSimilarOwnReport).not.toHaveBeenCalled();
    expect(createPetReport).not.toHaveBeenCalled();
  });

  it('shows the form at once but locks it, and opens no draft, until the session is known', () => {
    auth.loading = true;
    draft.phase = 'loading';
    try {
      mount(status);
      expect(document.querySelector('form')).toHaveAttribute('inert');
      expect(document.querySelector('#pet-color')).toBeDisabled();
      expect(screen.getByText(mn.form_draft_loading)).toBeInTheDocument();
      expect(usePetDraft.mock.lastCall?.at(-1)).toBe(false);
    } finally {
      auth.loading = false;
      draft.phase = 'editing';
    }
  });

  it.each(['a Facebook browser, where a draft cannot be carried to Chrome', 'a link to one of my pets'])('asks to sign in first in %s', reason => {
    if (reason.startsWith('a Facebook')) Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent + ' [FBAN/FBIOS;FBAV/400.0]' });
    else window.history.replaceState(null, '', '/report-lost?myPetId=50000000-0000-4000-8000-000000000021');
    mount(status);
    expect(screen.getByText('Зар оруулахын тулд нэвтэрнэ үү')).toBeInTheDocument();
    expect(document.querySelector('input[type=file]')).toBeNull();
    click('Нэвтрэх');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
