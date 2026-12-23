import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PetEditForm from '../../components/PetEditForm';
import AdoptionEditForm from '../../components/AdoptionEditForm';
import SittingEditForm from '../../components/SittingEditForm';

vi.mock('../../lib/i18n', () => ({ useLanguage: () => ({ t: (key: string) => key, lang: 'mn' }) }));
afterEach(cleanup);

const actions = { onSave: vi.fn(), onCancel: vi.fn(), saving: false };
const listing = { district: 'Чингэлтэй' as const, place: '15-р хороо', phone: '99112233' };

describe('public place reminder', () => {
  it.each([
    ['pet', <PetEditForm key="pet" {...actions} initial={{ ...listing, name: '', color: 'Хар' }} />],
    ['adoption', <AdoptionEditForm key="adoption" {...actions} initial={{ ...listing, name: '', type: 'Нохой', age: '', gender: 'Тодорхойгүй', breed: '', description: 'Номхон' }} />],
    ['sitting', <SittingEditForm key="sitting" {...actions} initial={{ ...listing, petType: 'Нохой', description: 'Туршлагатай', experience: '', isBeginner: false, availability: '', availableFrom: null, price: '' }} />],
  ])('describes the %s place field as public', (_name, form) => {
    render(form);
    expect(screen.getByDisplayValue(listing.place)).toHaveAccessibleDescription(/нийтэд харагдана.*хашааны дугаараа бүү/);
  });
});
