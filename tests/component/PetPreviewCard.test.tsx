import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import PetPreviewCard from '../../components/PetPreviewCard';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
const empty = { status: 'lost', name: '', type: '', color: '', district: '', place: '', phone: '', photoPreview: null } as const;
const show = (values: Partial<Parameters<typeof PetPreviewCard>[0]> = {}) =>
  render(<LanguageProvider><PetPreviewCard {...empty} {...values} /></LanguageProvider>);
afterEach(cleanup);

it('asks for the animal type instead of guessing one', () => {
  show();
  expect(screen.getByRole('heading')).toHaveTextContent(mn.preview_pick_type);
  expect(document.body).not.toHaveTextContent(mn.type_other);
  expect(document.querySelector('.place')).toBeNull();
});

it('writes the type once while there is no name', () => {
  show({ type: 'Нохой', color: 'Шаргал', district: 'Баянзүрх' });
  expect(screen.getByRole('heading')).toHaveTextContent(mn.type_dog);
  expect(screen.getAllByText(new RegExp(mn.type_dog))).toHaveLength(1);
  expect(screen.getByText('Шаргал')).toBeInTheDocument();
  expect(document.querySelector('.place')).toHaveTextContent('Баянзүрх');
  expect(document.querySelector('.place')).not.toHaveTextContent('—');
});

it('keeps the type in the summary once there is a name', () => {
  show({ type: 'Нохой', name: 'Бамбар', color: 'Шаргал' });
  expect(screen.getByRole('heading')).toHaveTextContent('Бамбар');
  expect(screen.getByText(`${mn.type_dog}, Шаргал`)).toBeInTheDocument();
});
