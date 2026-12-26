'use client';

import { hasHomeNumber } from '../../lib/placePrivacy';
import { useLanguage } from '../../lib/i18n';
import Icon from './icons';

/** Speaks up while a public place field holds a home number. It never blocks publishing. */
export default function ExactPlaceNotice({ place }: { place: string }) {
  const { t } = useLanguage();
  return <div role="status">
    {hasHomeNumber(place) && <p className="place-notice"><Icon name="alert" size={16} aria-hidden="true" /><span>{t('place_exact_warning')}</span></p>}
    <style jsx>{`
      .place-notice { display: flex; align-items: flex-start; gap: var(--sp-2); margin: var(--sp-2) 0 0; padding: var(--sp-2) var(--sp-3); color: var(--text-primary); background: color-mix(in srgb, var(--warning) 14%, var(--card)); border-radius: var(--r-sm); font-size: var(--text-xs); font-weight: 500; line-height: 1.5; }
      .place-notice :global(svg) { flex: 0 0 auto; margin-top: 2px; }
    `}</style>
  </div>;
}
