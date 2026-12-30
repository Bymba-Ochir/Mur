'use client';

import { useEffect, useState } from 'react';
import { fetchPets } from '../lib/petService';
import { useLanguage } from '../lib/i18n';
import type { Pet } from '../lib/types';
import ListingInvite from './ListingInvite';
import PetCard from './PetCard';
import SkeletonCard from './SkeletonCard';

const COUNT = 3;

/** The newest lost and found animals under a page that has no listing of its own yet. Without any, it takes no room. */
export default function RecentListings() {
  const { t } = useLanguage();
  const [pets, setPets] = useState<Pet[] | null>(null);

  useEffect(() => {
    let active = true;
    fetchPets({ pageSize: COUNT }).then(
      result => { if (active) setPets(result.pets); },
      () => { if (active) setPets([]); },
    );
    return () => { active = false; };
  }, []);

  if (pets?.length === 0) return null;
  return (
    <section className="recent" aria-labelledby="recent-listings-title" aria-busy={!pets}>
      <h2 id="recent-listings-title">{t('recent_listings_title')}</h2>
      <div className="recent-grid">
        {pets ? pets.map(pet => <PetCard key={pet.id} pet={pet} />) : Array.from({ length: COUNT }, (_, index) => <SkeletonCard key={index} />)}
        {pets && pets.length < COUNT && <ListingInvite beside={pets.length} quiet />}
      </div>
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
