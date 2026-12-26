import { expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ShareMenu from '../../components/ShareMenu';
import { DICT, LanguageProvider } from '../../lib/i18n';

const mn = DICT.mn;
it('keeps every way to share behind one button and returns focus on close', () => {
  render(<LanguageProvider><ShareMenu url="https://example.com/pets/one?returnTo=%2Flistings" title="pet"><button>poster</button></ShareMenu></LanguageProvider>);
  const trigger = screen.getByRole('button', { name: mn.share_native });
  expect(screen.queryByRole('dialog')).toBeNull();
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = within(screen.getByRole('dialog', { name: mn.detail_share_heading }));
  expect(dialog.getByRole('link', { name: mn.share_fb })).toHaveAttribute('href', expect.stringContaining(encodeURIComponent('https://example.com/pets/one')));
  expect(dialog.getByRole('button', { name: mn.share_copy })).toBeVisible();
  expect(dialog.getByRole('button', { name: 'poster' })).toBeVisible();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(trigger).toHaveFocus();
});
