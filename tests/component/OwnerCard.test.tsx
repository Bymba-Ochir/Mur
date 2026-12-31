import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
import OwnerCard from '../../components/OwnerCard';
import { FeedbackProvider } from '../../components/FeedbackButton';
import { ToastProvider } from '../../components/Toast';
import { DICT, LanguageProvider } from '../../lib/i18n';
import type { Owner } from '../../lib/owner';

const owner = { name: 'Жишээ Нэр', story: { mn: 'Туршилтын түүх.', en: 'Test story.' }, contact: { label: 'Имэйл бичих', href: 'mailto:test@example.com' } } satisfies Owner;
const show = (value: Owner | null) => render(<LanguageProvider><ToastProvider><FeedbackProvider><OwnerCard owner={value} /></FeedbackProvider></ToastProvider></LanguageProvider>);
afterEach(cleanup);

it('shows who runs Mur and how to reach them', () => {
  show(owner);
  expect(screen.getByRole('heading', { name: DICT.mn.owner_title })).toBeVisible();
  expect(screen.getByRole('heading', { name: owner.name })).toBeVisible();
  expect(screen.getByText(owner.story.mn)).toBeVisible();
  expect(screen.getByRole('link', { name: owner.contact.label })).toHaveAttribute('href', owner.contact.href);
  expect(screen.queryByRole('img', { name: owner.name })).toBeNull();
});

it('opens the feedback form when there is no public address', () => {
  show({ ...owner, contact: undefined });
  expect(screen.queryByRole('link')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: DICT.mn.feedback_title }));
  expect(screen.getByRole('dialog', { name: DICT.mn.feedback_title })).toBeVisible();
});

it('leaves nothing behind while the details are missing', () => {
  show(null);
  expect(screen.queryByRole('heading')).toBeNull();
});
