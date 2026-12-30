'use client';

import { useLanguage } from '../lib/i18n';
import type { Pet } from '../lib/types';
import PetCard from './PetCard';

/** The newest lost and found animals under a page that has no listing of its own yet. Without a full row, it takes no room. */
export default function RecentListings({ pets }: { pets: Pet[] }) {
  const { t } = useLanguage();
  if (!pets.length) return null;
  return (
    <section className="recent" aria-labelledby="recent-listings-title">
      <h2 id="recent-listings-title">{t('recent_listings_title')}</h2>
      <div className="recent-grid">{pets.map(pet => <PetCard key={pet.id} pet={pet} />)}</div>
      <style jsx>{`
        .recent { margin-top: var(--sp-6); }
        h2 { margin: 0 0 var(--sp-4); color: var(--text-primary); font-family: var(--font-display); font-size: var(--text-xl); }
        .recent-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; gap: var(--sp-4); }
        @media (max-width: 900px) {
          .recent-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .recent-grid > :global(:nth-child(3)) { display: none; }
        }
        @media (max-width: 600px) { .recent-grid { grid-template-columns: minmax(0, 1fr); } }
      `}</style>
    </section>
  );
}
