'use client';
import { useListingReturnPath } from '../../../lib/useListingFilters';
import { prepareListingReturn } from '../../../lib/listingPosition';
import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useCurrentLocation } from '../../../lib/useCurrentLocation';
import { fetchPetById, markResolved, updatePet, deletePet } from '../../../lib/petService';
import { useAuth } from '../../../lib/useAuth';
import { relativeTime } from '../../../lib/relativeTime';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ListingPoster from '../../../components/poster/ListingPoster';
import ShareButtons from '../../../components/ShareButtons';
import PetSightingsMap from '../../../components/PetSightingsMap';
import type { LocationMapFocus } from '../../../components/LocationMap';
import { useSightingFeed } from '../../../lib/useSightingFeed';
import { guestSightingMapPinId, sightingMapPinId } from '../../../lib/sightingPresentation';
import ReportButton from '../../../components/ReportButton';
import SightingsList, { type SightingsFormHandle } from '../../../components/SightingsList';
import GuestSightingInbox from '../../../components/GuestSightingInbox';
import type { GuestSightingDetails } from '../../../lib/guestSightings';
import PetIcon from '../../../components/PetIcon';
import Button from '../../../components/ui/Button';
import PetEditForm from '../../../components/PetEditForm';
import type { PetEditValues } from '../../../components/PetEditForm';
import { useToast } from '../../../components/Toast';
import { useLanguage } from '../../../lib/i18n';
import { fireConfetti } from '../../../lib/confetti';
import type { Pet } from '../../../lib/types';
import { getErrorMessage } from '../../../lib/utils';
import { getBreedLabel } from '../../../lib/petBreeds';
import PetImageGallery from '../../../components/PetImageGallery';
import FavoriteButton from '../../../components/FavoriteButton';
import Icon from '../../../components/ui/icons';
import ListingContact from '../../../components/ListingContact';
import { getOwnListingPhone } from '../../../lib/listingContact';

type PetDetailProps = { id: string; guestSightingSiteKey?: string };

export default function PetDetailClient(props: PetDetailProps) {
  const { user } = useAuth();
  return <PetDetailClientContent key={`${props.id}:${user?.id ?? 'guest'}`} {...props} />;
}

function PetDetailClientContent({ id, guestSightingSiteKey }: PetDetailProps) {
  const returnPath = useListingReturnPath("/listings");
  function handleReturnToListings(event: MouseEvent<HTMLElement>) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    prepareListingReturn(returnPath, id);
  }
  const { user } = useAuth();
  const router = useRouter();
  const showToast = useToast();
  const { t, lang } = useLanguage();
  const [pet, setPet] = useState<Pet | null>(null);
  const feed = useSightingFeed(pet?.id);
  const sightingsForm = useRef<SightingsFormHandle>(null);
  const [mapFocus, setMapFocus] = useState<LocationMapFocus | null>(null);
  const [privateSighting, setPrivateSighting] = useState<GuestSightingDetails | null>(null);
  const [error, setError] = useState<'missing' | 'load' | null>(null);
  const url = useCurrentLocation();
  const [resolving, setResolving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<PetEditValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const foundListing = pet?.status === 'found';
  const resolvedText = t(foundListing ? 'detail_owner_found_badge' : 'detail_resolved_badge');

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function load() {
    setError(null);
    try {
      const p = await fetchPetById(id);
      setPet(p);
      setEditForm({ name: p.name, color: p.color, place: p.place, district: p.district, phone: p.phone, phoneHidden: p.phoneHidden });
    } catch (e) {
      const missing = e && typeof e === 'object' && 'code' in e && (e.code === 'PGRST116' || e.code === '22P02');
      setError(missing ? 'missing' : 'load');
    }
  }

  async function startEditing() {
    if (!pet) return;
    try {
      const phone = pet.phoneHidden ? await getOwnListingPhone('pet', id) : pet.phone;
      setEditForm({ name: pet.name, color: pet.color, place: pet.place, district: pet.district, phone, phoneHidden: pet.phoneHidden });
      setEditing(true);
    } catch (reason) { showToast(getErrorMessage(reason, t('form_generic_error')), 'error'); }
  }

  async function handleResolve() {
    if (!confirm(t(foundListing ? 'detail_owner_found_confirm' : 'detail_resolve_confirm'))) return;
    setResolving(true);
    try {
      await markResolved(id);
      await load();
      fireConfetti();
      showToast(resolvedText, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, t('form_generic_error')), 'error');
    } finally {
      setResolving(false);
    }
  }

  async function handleSaveEdit(values: PetEditValues) {
    setSaving(true);
    try {
      await updatePet(id, values);
      setEditing(false);
      await load();
      showToast(t('detail_edit_success'), 'success');
    } catch (err) {
      showToast(getErrorMessage(err, t('form_generic_error')), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!confirm(t('detail_delete_confirm'))) return;
    setDeleting(true);
    try {
      await deletePet(id);
      router.push('/listings');
    } catch (err) {
      showToast(getErrorMessage(err, t('form_generic_error')), 'error');
      setDeleting(false);
    }
  }

  if (error) return (
    <div className="page-shell page-shell--narrow">
      <div className="state-panel state-panel--error" role="alert">
        <span className="state-panel__icon"><Icon name="alert" size={28} /></span>
        <h2>{t(error === 'missing' ? 'detail_not_found' : 'detail_load_failed')}</h2>
        {error === 'load' && <p>{t('report_try_connection')}</p>}
        <div className="detail-actions">
          {error === 'load' && <Button variant="secondary" onClick={() => void load()}>{t('err_retry')}</Button>}
          <Button as="link" href={returnPath} onClick={handleReturnToListings} variant="ghost">{t('detail_back_listings')}</Button>
        </div>
      </div>
    </div>
  );
  if (!pet) return <div className="page-shell page-shell--detail"><div className="detail-skeleton" role="status" aria-live="polite"><span className="sr-only">{t('detail_loading')}</span><div className="skeleton-media skel-row" /><div className="skeleton-copy"><div className="skeleton-line skeleton-line--short skel-row" /><div className="skeleton-line skeleton-line--title skel-row" /><div className="skeleton-line skel-row" /><div className="skeleton-card skel-row" /></div></div></div>;

  const typeLabel = pet.type === 'Нохой' ? t('type_dog') : pet.type === 'Муур' ? t('type_cat') : t('type_other');
  const title = `${pet.status === 'lost' ? t('nav_lost') : t('nav_found')} ${typeLabel}${pet.name ? ' — ' + pet.name : ''}`;
  const isOwner = user && pet.createdBy && user.id === pet.createdBy;
  const guestReportKey = pet.createdBy && !pet.resolved ? guestSightingSiteKey : undefined;

  return (
    <div className="page-shell page-shell--detail">
      <div className="detail-back"><Button as="link" href={returnPath} onClick={handleReturnToListings} variant="ghost" size="sm"><Icon name="arrowLeft" size={16} />{t('detail_back_listings')}</Button></div>
      <div className="detail-grid">

        <header className="detail-heading">
          <div className="detail-meta">
            <span className="detail-status" role="status" data-state={pet.resolved ? 'resolved' : pet.status}>
              {pet.resolved ? resolvedText : t(foundListing ? 'report_found_eyebrow' : 'report_lost_eyebrow')}
            </span>
            {pet.createdAt && <time dateTime={pet.createdAt}><Icon name="calendar" size={15} aria-hidden="true" /> {relativeTime(pet.createdAt, lang)}</time>}
          </div>
          <h1>{pet.name || typeLabel}</h1>
          {pet.district && <p className="location-summary"><Icon name="pin" size={17} aria-hidden="true" />{pet.district}</p>}
        </header>

        <figure className={`detail-media${pet.resolved ? ' is-resolved' : ''}`}>
          <div className="media-frame">
            {pet.photoURLs.length ? (
              <PetImageGallery expandable images={pet.photoURLs} alt={`${typeLabel}${pet.name ? ', ' + pet.name : ''}${pet.color ? ', ' + pet.color : ''}`} />
            ) : (
              <div className="media-placeholder">
                <span className="placeholder-icon" aria-hidden="true"><PetIcon type={pet.type} size={72} /></span>
                <span>{t('detail_no_photo')}</span>
              </div>
            )}
          </div>
        </figure>

        <div className="detail-entry-actions">
          {!pet.resolved && (user || guestReportKey) && <Button variant="primary" aria-controls="sighting-form"
            onClick={() => sightingsForm.current?.open()}>
            <Icon name="pin" size={18} aria-hidden="true" /> {t('sightings_title')}
          </Button>}
          {!editing && <a className="contact-shortcut" href="#listing-contact">
            <Icon name="message" size={18} aria-hidden="true" /> {t('detail_contact_heading')}
          </a>}
          {!user && guestReportKey && <p>{t('sightings_guest_hint')}</p>}
        </div>

        <div className="detail-info">
          {!editing ? (
            <section className="info-card" aria-labelledby="pet-info-heading">
              <h2 id="pet-info-heading">{t('detail_info_heading')}</h2>
              <dl className="pet-facts">
                <div><dt>{t('detail_type').replace(':', '')}</dt><dd>{typeLabel}</dd></div>
                {pet.color && <div><dt>{t('detail_features')}</dt><dd>{pet.color}</dd></div>}
                {pet.breed && <div><dt>{t('detail_breed').replace(':', '')}</dt><dd>{getBreedLabel(pet.breed, lang)}</dd></div>}
                <div><dt>{t('detail_district').replace(':', '')}</dt><dd>{pet.district}</dd></div>
                <div><dt>{t('detail_place').replace(':', '')}</dt><dd>{pet.place}</dd></div>
                {pet.hasReward && <div className="reward-row"><dt>{t('reward_prefix')}</dt><dd><Icon name="check" size={18} aria-label={t('reward_prefix')} /></dd></div>}
              </dl>

              <div className="contact-block" id="listing-contact" tabIndex={-1}>
                <h3>{t('detail_contact_heading')}</h3>
                <ListingContact listing={{ kind: 'pet', id: pet.id, ownerId: pet.createdBy }} phone={pet.phone} hidden={pet.phoneHidden} />
                <div className="contact-actions"><FavoriteButton petId={pet.id} /></div>
                {pet.createdBy && <Link href={`/users/${pet.createdBy}`} className="owner-link">{t('detail_owner_profile')} <span aria-hidden="true">→</span></Link>}
              </div>
            </section>
          ) : (
            editForm && (
              <PetEditForm
                initial={editForm}
                onSave={handleSaveEdit}
                onCancel={() => setEditing(false)}
                saving={saving}
              />
            )
          )}

          {isOwner && !editing && (
            <section className="owner-panel" aria-labelledby="owner-actions-heading">
              <h2 id="owner-actions-heading">{t('detail_owner_actions')}</h2>
              <div className="owner-actions">
                <Button variant="ghost" onClick={() => void startEditing()}><Icon name="pencil" size={16} aria-hidden="true" /> {t('detail_edit_btn')}</Button>
                <Button variant="danger" onClick={handleDelete} disabled={deleting} aria-busy={deleting}><Icon name="trash" size={16} aria-hidden="true" /> {deleting ? t('detail_deleting') : t('detail_delete_btn')}</Button>
                {!pet.resolved && <Button onClick={handleResolve} disabled={resolving} aria-busy={resolving} variant="secondary"><Icon name="check" size={16} aria-hidden="true" /> {resolving ? t('detail_resolving') : t(foundListing ? 'detail_owner_found_btn' : 'detail_resolve_btn')}</Button>}
              </div>
            </section>
          )}
        </div>
      </div>

      {((pet.lat != null && pet.lng != null) || feed.sightings.some(sightingMapPinId) || (isOwner && privateSighting)) && (
        <section className="detail-section map-section" aria-labelledby="pet-map-heading">
          <div className="section-heading"><div><h2 id="pet-map-heading">{t('detail_map_heading')}</h2><p>{t(pet.lat != null && pet.lng != null ? 'detail_last_seen_loc' : 'sightings_map_locations')}</p></div></div>
          <PetSightingsMap lat={pet.lat} lng={pet.lng} sightings={feed.sightings} focus={mapFocus}
            ownerPetId={isOwner ? pet.id : undefined} privateSighting={isOwner ? privateSighting : null} />
        </section>
      )}

      <SightingsList ref={sightingsForm} petId={pet.id} resolved={Boolean(pet.resolved)} feed={feed} onShowOnMap={pinId => {
          setPrivateSighting(null);
          setMapFocus({ pinId });
        }}
        guestSiteKey={guestReportKey}
        initialCenter={pet.lat != null && pet.lng != null ? { lat: pet.lat, lng: pet.lng } : null}
        ownerPanel={isOwner ? <GuestSightingInbox petId={pet.id} resolved={Boolean(pet.resolved)}
          onPublicChange={feed.load} onShowOnMap={report => {
            setPrivateSighting(report);
            setMapFocus({ pinId: guestSightingMapPinId(report.id) });
          }} /> : undefined} />

      <section className="detail-section share-section" aria-labelledby="pet-share-heading">
        <div className="section-heading"><div><h2 id="pet-share-heading">{t('detail_share_heading')}</h2><p>{t('detail_share_hint')}</p></div></div>
        <ShareButtons url={url} title={title} />
        <ListingPoster pet={pet} english={lang === 'en'} />
        <ReportButton petId={pet.id} />
      </section>

      <style jsx>{`
        .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
        .detail-back { margin-bottom: 8px; }
        .detail-back :global(.btn-base) { padding-inline: 0; border-color: transparent; color: var(--text-secondary); }
        .page-shell--detail { width: min(100%, var(--container-xl)); }
        .detail-grid {
          display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(365px, 1fr);
          grid-template-areas: "photo title" "photo actions" "photo facts";
          grid-template-rows: auto auto 1fr;
          gap: 18px clamp(20px, 3vw, 36px); align-items: start; margin-bottom: var(--sp-5);
        }
        .detail-heading { grid-area: title; min-width: 0; }
        .detail-heading h1 { margin: 10px 0 0; font-size: clamp(1.8rem, 3.4vw, 2.625rem); line-height: 1.13; letter-spacing: -.035em; font-weight: 750; overflow-wrap:anywhere; }
        .detail-meta, .detail-meta time, .location-summary {
          display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: var(--text-sm);
        }
        .detail-meta { flex-wrap:wrap; gap:12px; }
        .detail-status {
          --tone: var(--accent); display:inline-flex; align-items:center; gap:7px; border-radius:var(--r-pill);
          padding: 6px 12px; font-size: 13px; font-weight: 700;
          color:var(--text-primary); background:color-mix(in srgb, var(--tone) 16%, var(--surface-2));
        }
        .detail-status::before { content:""; width:8px; height:8px; border-radius:50%; background:var(--tone); }
        .detail-status[data-state="found"] { --tone:var(--found-deep); }
        .detail-status[data-state="resolved"] { --tone:var(--success); }
        .location-summary { margin:8px 0 0; font-weight:600; }
        .detail-entry-actions {
          grid-area:actions; display: flex; flex-wrap: wrap; gap: 9px; min-width:0;
        }
        .detail-entry-actions :global(.btn-base), .detail-entry-actions .contact-shortcut {
          display:inline-flex; flex:1 1 130px; gap:7px; min-height:50px; padding:10px 8px;
          justify-content:center; align-items:center; border-radius:14px; margin:0;
          font-size:var(--text-sm); font-weight:700; text-align:center;
        }
        .detail-entry-actions .contact-shortcut {
          border:1px solid color-mix(in srgb,var(--primary) 40%,var(--border-subtle));
          background:color-mix(in srgb,var(--primary) 8%,var(--surface-2)); color:var(--text-primary);
        }
        .contact-shortcut:hover { background:var(--surface-3); }
        .detail-entry-actions p { flex:1 0 100%; margin:0; color:var(--text-secondary); font-size:var(--text-xs); }
        .detail-media { grid-area:photo; min-width:0; width:100%; margin:0; }
        .detail-info { grid-area:facts; }
        .media-frame {
          position: relative; width: 100%; aspect-ratio: 1.12; display: grid; place-items: center;
          overflow: hidden; background: var(--thumb-bg); border: 1px solid var(--border-subtle);
          border-radius: 22px;
        }
        .detail-media.is-resolved .media-frame { opacity: .72; filter: saturate(.75); }
        .media-placeholder { display: grid; justify-items: center; gap: var(--sp-3); color: var(--text-secondary); font-size: var(--text-sm); }
        .placeholder-icon {
          width: 124px; height: 124px; display: grid; place-items: center; color: var(--primary);
          background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: 50%;
        }
        .detail-info { min-width: 0; display: flex; flex-direction: column; gap: var(--sp-3); }
        .info-card, .owner-panel, .detail-section {
          padding: var(--sp-4); background: var(--surface-2); border: 1px solid var(--border-subtle);
          border-radius: 16px;
        }
        .info-card > h2, .owner-panel h2 { margin-bottom: 8px; font-size: var(--text-lg); font-weight: 600; }
        .pet-facts { display: grid; margin: 0; }
        .pet-facts > div {
          display: grid; grid-template-columns: minmax(96px, .7fr) minmax(0, 1.3fr); gap: var(--sp-3);
          padding: var(--sp-2) 0; border-bottom: 1px solid var(--border-subtle);
        }
        .pet-facts dt { color: var(--text-secondary); font-size: var(--text-xs); font-weight: 650; }
        .pet-facts dd { margin: 0; color: var(--text-primary); font-size: var(--text-sm); line-height: 1.5; overflow-wrap: anywhere; }
        .reward-row dd { display: flex; align-items: center; gap: var(--sp-1); color: var(--accent); font-weight: 650; }
        .contact-block { padding-top: var(--sp-4); scroll-margin-top:calc(var(--nav-h) + 24px); }
        .contact-block h3 { margin-bottom: var(--sp-2); font-size: var(--text-base); }
        .contact-actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--sp-2); margin-top: var(--sp-2); }
        .owner-link {
          min-height: 40px; display: inline-flex; align-items: center; gap: var(--sp-1); margin-top: var(--sp-2);
          color: var(--field-label); font-size: var(--text-xs); font-weight: 650; text-decoration: underline;
          text-decoration-color: transparent; text-underline-offset: 4px;
        }
        .owner-link:hover { text-decoration-color: currentColor; }
        .owner-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
        .owner-actions :global(.btn-base:last-child:nth-child(3)) { grid-column: 1 / -1; }
        .detail-section { margin-top: var(--sp-5); }
        .map-section { padding-bottom: var(--sp-4); }
        .share-section :global(.share-btn) {
          border: 1px solid var(--border-subtle); border-radius: 10px;
          background: var(--surface-2); color: var(--text-primary);
          transition: background-color var(--dur-fast) var(--ease-out);
        }
        .share-section :global(.share-btn:hover) { background: var(--surface-3); transform: none; box-shadow: none; filter: none; }
        .detail-skeleton { display: grid; grid-template-columns: 1.1fr .9fr; gap: var(--sp-6); align-items: start; }
        .skeleton-media { aspect-ratio: 4 / 3; border-radius: var(--r-xl); }
        .skeleton-copy { display: grid; gap: var(--sp-3); }
        .skeleton-line { height: 14px; border-radius: var(--r-sm); }
        .skeleton-line--short { width: 34%; }
        .skeleton-line--title { width: 76%; height: 30px; }
        .skeleton-card { height: 280px; border-radius: var(--r-lg); }
        @media (max-width: 900px) {
          .detail-grid, .detail-skeleton { grid-template-columns:minmax(0, 1fr); gap:var(--sp-4); }
          .detail-grid { grid-template-areas:"title" "photo" "actions" "facts"; grid-template-rows:auto; }
          .media-frame { aspect-ratio: 3 / 2; }
          .detail-heading { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; }
          .detail-meta { width:100%; }
          .detail-heading h1, .location-summary { margin:0; }
          .skeleton-media { aspect-ratio: 16 / 10; }
        }
        @media (max-width: 640px) {
          .detail-grid { gap: var(--sp-3); margin-bottom: var(--sp-4); }
          .media-frame { aspect-ratio: 1.08; border-radius: 18px; }
          .placeholder-icon { width: 96px; height: 96px; }
          .info-card, .owner-panel, .detail-section { padding: var(--sp-3); border-radius: var(--r-md); }
          .pet-facts > div { grid-template-columns: minmax(76px, .75fr) minmax(0, 1.25fr); gap: 8px; }
          .contact-actions { grid-template-columns: 1fr; }
          .owner-actions { grid-template-columns: 1fr; }
          .owner-actions :global(.btn-base) { width: 100%; }
          .owner-actions :global(.btn-base:last-child:nth-child(3)) { grid-column: auto; }
          .detail-section { margin-top: var(--sp-4); }
        }
        @media (prefers-reduced-motion: reduce) { .share-section :global(.share-btn) { transition: none; } }
      `}</style>
    </div>
  );
}
