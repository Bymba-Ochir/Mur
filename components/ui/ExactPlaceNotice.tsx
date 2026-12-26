'use client';

import { hasHomeNumber, publicPlace } from '../../lib/placePrivacy';
import { useLanguage } from '../../lib/i18n';
import Icon from './icons';

/** While a place field holds a home number, shows what the public listing will say instead. */
export default function ExactPlaceNotice({ place }: { place: string }) {
  const { t } = useLanguage();
  const shown = publicPlace(place);
  return <div role="status">
    {hasHomeNumber(place) && <p className="place-notice"><Icon name="lock" size={16} aria-hidden="true" /><span>{shown ? <>{t('place_exact_hidden')} <strong>{shown}</strong></> : t('place_exact_only')}</span></p>}
    <style jsx>{`
      .place-notice { display: flex; align-items: flex-start; gap: var(--sp-2); margin: var(--sp-2) 0 0; padding: var(--sp-2) var(--sp-3); color: var(--text-primary); background: color-mix(in srgb, var(--warning) 14%, var(--card)); border-radius: var(--r-sm); font-size: var(--text-xs); font-weight: 500; line-height: 1.5; overflow-wrap: anywhere; }
      .place-notice :global(svg) { flex: 0 0 auto; margin-top: 2px; }
    `}</style>
  </div>;
}
