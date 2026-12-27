'use client';
import { useListingFilters } from '../lib/useListingFilters';
import { useState } from 'react';
import PetCardView from './PetCardView';
import { useLanguage } from '../lib/i18n';
import { areaName } from '../lib/areaNames';
import { SIGHTING_FORM_HASH } from '../lib/sightingPresentation';
import { useAuth } from '../lib/useAuth';
import type { Pet } from '../lib/types';
import { getBreedLabel } from '../lib/petBreeds';
import PetImageGallery from './PetImageGallery';

export default function PetCard({ pet, photoMatchLabel, priority }: { pet: Pet; photoMatchLabel?: string; priority?: boolean }) {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const { query } = useListingFilters();
  const [revealed, setRevealed] = useState(false);

  const typeLabel = pet.type === 'Нохой' ? t('type_dog') : pet.type === 'Муур' ? t('type_cat') : t('type_other');

  const detailHref = `/pets/${pet.id}${query ? "?returnTo=" + encodeURIComponent("/listings" + query) : ""}`;

  // Same rule as the listing page: a report needs an open listing with an owner to receive it.
  const canReportSighting = pet.status === 'lost' && !pet.resolved && Boolean(pet.createdBy) && pet.createdBy !== user?.id;

  return (
    <PetCardView
      status={pet.status}
      badgeLabel={pet.status === 'lost' ? t('listings_badge_lost') : t('listings_badge_found')}
      name={pet.name}
      type={pet.type}
      typeLabel={typeLabel}
      breed={pet.breed ? getBreedLabel(pet.breed, lang) : undefined}
      color={pet.color}
      district={areaName(pet.district, lang)}
      phone={pet.phoneHidden ? '' : pet.phone}
      createdAt={pet.createdAt || undefined}
      photoMatchLabel={photoMatchLabel}
      hasReward={pet.hasReward}
      rewardLabel={t('reward_prefix')}
      showPhoneLabel={t('listings_card_show_phone')}
      callPhoneLabel={t('listings_card_call')}
      detailHref={detailHref}
      sightingHref={canReportSighting ? detailHref + SIGHTING_FORM_HASH : undefined}
      sightingLabel={t('sightings_title')}
      detailLabel={t('listings_card_detail')}
      language={lang}
      // The server sends a masked number; the full one shows as soon as the browser has it.
      revealed={revealed && !pet.phone?.includes('*')}
      onRevealPhone={() => setRevealed(true)}
      imageNode={
        pet.photoURLs.length ? (
          <PetImageGallery priority={priority} href={detailHref} linkLabel={`${t('listings_card_detail')}: ${pet.name || typeLabel}`} images={pet.photoURLs} alt={`${typeLabel}${pet.name ? ' — ' + pet.name : ''}, ${pet.color || ''}`} />
        ) : undefined
      }
    />
  );
}
