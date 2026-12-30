import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PetProfileLayout from '../../components/PetProfileLayout';
import { DICT, LanguageProvider } from '../../lib/i18n';
import type { PetProfileData } from '../../lib/types';

vi.mock('../../lib/useAuth', () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock('../../components/MessageButton', () => ({ default: () => <button>Chat</button> }));
vi.mock('../../components/ReportLostPetButton', () => ({ default: () => <button>Lost</button> }));
afterEach(cleanup);

const mn = DICT.mn;
const pet: PetProfileData = {
  kind: 'mypet', id: 'one', name: 'Хасар', type: 'Нохой', age: null, breed: null, gender: null, weight: null, description: null,
  photoUrl: null, phone: null, district: null, place: null, createdAt: '2026-12-01T00:00:00Z', isOwner: true,
};
const show = (data: PetProfileData) => render(<LanguageProvider><PetProfileLayout data={data} /></LanguageProvider>);

it('offers no sharing on a record that only its owner can open', () => {
  show(pet);
  expect(screen.queryByRole('button', { name: mn.share_native })).toBeNull();
  expect(screen.getByRole('link', { name: mn.profiles_back_to_pets })).toHaveAttribute('href', '/my-pets');
});

it('shares an adoption profile and leads back to its listing', () => {
  show({ ...pet, kind: 'adoption', isOwner: false, district: 'Баянзүрх' });
  expect(screen.getByRole('button', { name: mn.share_native })).toBeVisible();
  expect(screen.getByRole('link', { name: mn.profiles_back_to_listing })).toHaveAttribute('href', '/adoptions/one');
});
