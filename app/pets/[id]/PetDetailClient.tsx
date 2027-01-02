'use client';
import { useListingReturnPath } from '../../../lib/useListingFilters';
import { prepareListingReturn } from '../../../lib/listingPosition';
import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useCurrentLocation } from '../../../lib/useCurrentLocation';
import { fetchPetById, markResolved, updatePet, deletePet } from '../../../lib/petService';
import { useAuth } from '../../../lib/useAuth';
import { relativeTime } from '../../../lib/relativeTime';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ListingPoster from '../../../components/poster/ListingPoster';
import ShareMenu from '../../../components/ShareMenu';
import PetSightingsMap from '../../../components/PetSightingsMap';
import type { LocationMapFocus } from '../../../components/LocationMap';
import { useSightingFeed } from '../../../lib/useSightingFeed';
import { guestSightingMapPinId, SIGHTING_FORM_HASH, sightingMapPinId } from '../../../lib/sightingPresentation';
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
import { areaName } from '../../../lib/areaNames';
import { fireConfetti } from '../../../lib/confetti';
import type { Pet } from '../../../lib/types';
import { getErrorMessage } from '../../../lib/utils';
import { getBreedLabel } from '../../../lib/petBreeds';
import PetImageGallery from '../../../components/PetImageGallery';
import PetDetailSkeleton from './PetDetailSkeleton';
import FavoriteButton from '../../../components/FavoriteButton';
import Icon from '../../../components/ui/icons';
import ListingContact from '../../../components/ListingContact';
import { getOwnListingPhone } from '../../../lib/listingContact';

type PetDetailProps = { id: string; guestSightingSiteKey?: string; firstPhoto?: ReactNode };

export default function PetDetailClient(props: PetDetailProps) {
  const { user } = useAuth();
  return <PetDetailClientContent key={`${props.id}:${user?.id ?? 'guest'}`} {...props} />;
}

function PetDetailClientContent({ id, guestSightingSiteKey, firstPhoto }: PetDetailProps) {
  const returnPath = useListingReturnPath("/listings");
  function handleReturnToListings(event: MouseEvent<HTMLElement>) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    prepareListingReturn(returnPath, id);
  }
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const showToast = useToast();
  const { t, lang } = useLanguage();
  const [pet, setPet] = useState<Pet | null>(null);
  const feed = useSightingFeed(pet?.id);
  const sightingsForm = useRef<SightingsFormHandle>(null);
  const openedFromLink = useRef(false);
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

  // «Би харсан» on a listing card links straight to the form.
  useEffect(() => {
    if (!pet || pet.resolved || authLoading || openedFromLink.current || window.location.hash !== SIGHTING_FORM_HASH) return;
    openedFromLink.current = true;
    sightingsForm.current?.open();
  }, [pet, authLoading]);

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
          <Button as="link" href={returnPath} onClick={handleReturnToListings} variant="secondary">{t('detail_back_listings')}</Button>
        </div>
      </div>
    </div>
  );
  if (!pet) return <PetDetailSkeleton photo={firstPhoto} />;

  const typeLabel = pet.type === 'Нохой' ? t('type_dog') : pet.type === 'Муур' ? t('type_cat') : t('type_other');
  const title = `${pet.status === 'lost' ? t('nav_lost') : t('nav_found')} ${typeLabel}${pet.name ? ' — ' + pet.name : ''}`;
  const isOwner = Boolean(user && pet.createdBy && user.id === pet.createdBy);
  const guestReportKey = pet.createdBy && !pet.resolved ? guestSightingSiteKey : undefined;

  return (
    <div className="page-shell page-shell--detail">
      <div className="detail-back"><Button as="link" href={returnPath} onClick={handleReturnToListings} variant="ghost" size="sm"><Icon name="arrowLeft" size={16} />{t('detail_back_listings')}</Button></div>
      <div className={`detail-grid${editing ? ' is-editing' : ''}`}>

        <header className="detail-heading">
          <div className="detail-meta">
            <span className="detail-status" role="status" data-state={pet.resolved ? 'resolved' : pet.status}>
              {pet.resolved ? resolvedText : t(foundListing ? 'nav_found' : 'nav_lost')}
            </span>
            {pet.hasReward && !pet.resolved && <span className="detail-reward"><Icon name="sparkles" size={15} aria-hidden="true" /> {t('reward_prefix')}</span>}
            {pet.createdAt && <time dateTime={pet.createdAt}><Icon name="calendar" size={15} aria-hidden="true" /> {relativeTime(pet.createdAt, lang)}</time>}
          </div>
          <h1>{pet.name || typeLabel}</h1>
          {pet.district && <p className="location-summary"><Icon name="pin" size={17} aria-hidden="true" />{areaName(pet.district, lang)}</p>}
        </header>

        <figure className={`detail-media${pet.resolved ? ' is-resolved' : ''}${isOwner ? ' is-own' : ''}`}>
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
          {!pet.resolved && (user || guestReportKey) && <Button variant={isOwner ? 'secondary' : 'primary'}
            onClick={() => sightingsForm.current?.open()}>
            <Icon name="eye" size={18} aria-hidden="true" /> {t('sightings_title')}
          </Button>}
          {!editing && !isOwner && <a className="contact-shortcut" href="#listing-contact">
            <Icon name="message" size={18} aria-hidden="true" /> {t('detail_contact_heading')}
          </a>}
          <ShareMenu url={url} title={title} primary={isOwner && !pet.resolved}>
            <ListingPoster pet={pet} english={lang === 'en'} />
          </ShareMenu>
          {!user && guestReportKey && <p>{t('sightings_guest_hint')}</p>}
        </div>

        <div className={`detail-info${isOwner && !editing ? ' with-owner' : ''}`}>
          {!editing ? (
            <section className="info-card" aria-labelledby="pet-info-heading">
              <h2 id="pet-info-heading">{t('detail_info_heading')}</h2>
              <dl className="pet-facts">
                {pet.color && <div className="wide"><dt>{t('detail_features')}</dt><dd>{pet.color}</dd></div>}
                <div><dt>{t('detail_type').replace(':', '')}</dt><dd>{typeLabel}</dd></div>
                {pet.breed && <div><dt>{t('detail_breed').replace(':', '')}</dt><dd>{getBreedLabel(pet.breed, lang)}</dd></div>}
                <div><dt>{t('detail_district').replace(':', '')}</dt><dd>{areaName(pet.district, lang)}</dd></div>
                {pet.place && <div><dt>{t('detail_place').replace(':', '')}</dt><dd>{pet.place}</dd></div>}
              </dl>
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
                <Button variant="secondary" onClick={() => void startEditing()}><Icon name="pencil" size={16} aria-hidden="true" /> {t('detail_edit_btn')}</Button>
                <Button variant="danger" onClick={handleDelete} disabled={deleting} aria-busy={deleting}><Icon name="trash" size={16} aria-hidden="true" /> {deleting ? t('detail_deleting') : t('detail_delete_btn')}</Button>
                {!pet.resolved && <Button onClick={handleResolve} disabled={resolving} aria-busy={resolving} variant="secondary"><Icon name="check" size={16} aria-hidden="true" /> {resolving ? t('detail_resolving') : t(foundListing ? 'detail_owner_found_btn' : 'detail_resolve_btn')}</Button>}
              </div>
            </section>
          )}
        </div>

        {!editing && (
          <section className="info-card contact-block" id="listing-contact" aria-labelledby="pet-contact-heading" tabIndex={-1}>
            <h2 id="pet-contact-heading">{t('detail_contact_heading')}</h2>
            <ListingContact listing={{ kind: 'pet', id: pet.id, ownerId: pet.createdBy }} phone={pet.phone} hidden={pet.phoneHidden}
              payWarning={!pet.resolved && (pet.status === 'lost' ? isOwner : !isOwner)} />
            {!isOwner && <div className="contact-actions"><FavoriteButton petId={pet.id} /></div>}
            {pet.createdBy && <Link href={`/users/${pet.createdBy}`} className="text-link text-link--icon owner-link"><Icon name="user" size={17} aria-hidden="true" />{t('detail_owner_profile')}</Link>}
          </section>
        )}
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

      <ReportButton petId={pet.id} />

      <style jsx>{`
        .sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
        .page-shell--detail { width: min(100%, var(--container-xl)); }
        .detail-grid {
          display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(365px, 1fr);
          grid-template-areas: "photo title" "photo actions" "photo contact" "facts facts";
          grid-template-rows: auto auto 1fr auto;
          gap: 18px clamp(20px, 3vw, 36px); align-items: start; margin-bottom: var(--sp-5);
        }
        .detail-heading { grid-area: title; min-width: 0; }
        .detail-heading h1 { margin: 10px 0 0; font-size: var(--page-title); line-height: 1.13; letter-spacing: -.035em; font-weight: 700; overflow-wrap:anywhere; }
        .detail-meta, .detail-meta time, .location-summary {
          display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: var(--text-base);
        }
        .detail-meta { flex-wrap:wrap; gap:12px; }
        .detail-status {
          --tone: var(--alert); display:inline-flex; align-items:center; gap:var(--sp-2); border-radius:var(--r-sm);
          padding: var(--sp-1) var(--sp-2); font-size: var(--text-xs); font-weight: 600;
          color:var(--text-primary); background:var(--surface-2); border:1px solid var(--border-subtle);
        }
        .detail-reward {
          display:inline-flex; align-items:center; gap:var(--sp-1); padding:var(--sp-1) var(--sp-2); border-radius:var(--r-sm); border:1px solid transparent;
          font-size:var(--text-xs); font-weight:600; color:var(--text-primary);
          background:color-mix(in srgb, var(--warning) 30%, var(--surface-2));
        }
        .detail-status::before { content:""; width:6px; height:6px; border-radius:50%; background:var(--tone); }
        .detail-status[data-state="found"] { --tone:var(--found-deep); }
        .detail-status[data-state="resolved"] { --tone:var(--success); }
        .location-summary { margin:8px 0 0; font-weight:600; }
        .detail-entry-actions {
          grid-area:actions; display: flex; flex-wrap: wrap; gap: 9px; min-width:0;
        }
        .detail-entry-actions :global(.btn-base), .detail-entry-actions .contact-shortcut {
          display:inline-flex; flex:1 1 auto; gap:7px; white-space:nowrap; padding:var(--sp-2);
          justify-content:center; align-items:center; border-radius: var(--r-sm); margin:0;
          font-size:var(--text-base); text-align:center;
        }
        .contact-shortcut:hover { background:var(--btn-soft-hover); }
        .detail-entry-actions p { flex:1 0 100%; margin:0; color:var(--text-secondary); font-size:var(--text-xs); }
        .detail-media { grid-area:photo; min-width:0; width:100%; margin:0; display:grid; grid-template-columns:minmax(0, 1fr); align-self:stretch; }
        /* The photo is at least this tall and grows to end level with the contact card. */
        .detail-media::before { content:''; grid-area:1 / 1; align-self:start; width:100%; aspect-ratio:1.5; }
        /* An owner has no message button here, so the card and the photo are lower. */
        @media (min-width: 901px) { .detail-media.is-own::before { aspect-ratio:1.7; } }
        .detail-info { grid-area:facts; }
        .media-frame {
          grid-area: 1 / 1; min-width: 0; position: relative; width: 100%; display: grid; place-items: center;
          overflow: hidden; background: var(--thumb-bg); border: 1px solid var(--border-subtle);
          border-radius: var(--r-lg);
        }
        .detail-media.is-resolved .media-frame { opacity: .72; filter: saturate(.75); }
        .media-placeholder { display: grid; justify-items: center; gap: var(--sp-3); color: var(--text-secondary); font-size: var(--text-base); }
        .placeholder-icon {
          width: 124px; height: 124px; display: grid; place-items: center; color: var(--primary);
          background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: 50%;
        }
        .detail-info { min-width: 0; display: flex; flex-direction: column; gap: var(--sp-3); }
        .info-card, .owner-panel, .detail-section {
          padding: var(--sp-4); background: var(--surface-2); border: 1px solid var(--border-subtle);
          border-radius: var(--r-md);
        }
        .info-card > h2, .owner-panel h2 { margin-bottom: 8px; font-size: var(--text-lg); }
        .map-section h2 { font-size: var(--text-lg); }
        .pet-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); column-gap: var(--sp-6); margin: 0; }
        .pet-facts > div {
          display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: var(--sp-3);
          padding: var(--sp-2) 0; border-bottom: 1px solid var(--border-subtle);
        }
        /* A description needs the whole line; the short facts share the lines below. */
        .pet-facts > .wide { grid-column: 1 / -1; }
        .pet-facts dt { color: var(--text-secondary); font-size: var(--text-xs); font-weight: 600; }
        .pet-facts dd { margin: 0; color: var(--text-primary); font-size: var(--text-base); line-height: 1.5; overflow-wrap: anywhere; }
        .contact-block { grid-area:contact; align-self:stretch; display:flex; flex-direction:column; min-width:0; scroll-margin-top:calc(var(--nav-h) + 24px); }
        .contact-actions { display: grid; }
        .owner-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); }
        .owner-actions :global(.btn-base:last-child:nth-child(3)) { grid-column: 1 / -1; }
        .detail-section { margin-top: var(--sp-5); }
        .map-section { padding-bottom: var(--sp-4); }
        /* The contact card is right below, so a jump to it would only repeat it. */
        @media (min-width: 901px) {
          .detail-entry-actions .contact-shortcut { display:none; }
          .detail-info.with-owner { display:grid; grid-template-columns:minmax(0, 1.45fr) minmax(365px, 1fr); gap:18px clamp(20px, 3vw, 36px); align-items:start; }
          .detail-grid.is-editing { grid-template-areas:"photo title" "photo actions" "photo facts"; grid-template-rows:auto auto 1fr; }
          .is-editing .detail-media { align-self:start; }
        }
        @media (max-width: 900px) {
          .detail-grid { grid-template-columns:minmax(0, 1fr); gap:var(--sp-4); }
          .detail-grid { grid-template-areas:"title" "photo" "actions" "facts" "contact"; grid-template-rows:auto; }
          .detail-media::before { aspect-ratio: 3 / 2; }
          .detail-heading { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; }
          .detail-meta { width:100%; }
          .detail-heading h1, .location-summary { margin:0; }
        }
        @media (max-width: 640px) {
          .detail-grid { gap: var(--sp-3); margin-bottom: var(--sp-4); }
          .detail-media::before { aspect-ratio: 1.08; }
          /* All three actions stay on one line; the words matter more than the icons. */
          .detail-entry-actions { gap: var(--sp-2); }
          /* Report, contact, share: each one step lighter than the one before it. */
          .detail-entry-actions > .contact-shortcut ~ :global(.btn-base[data-variant="secondary"]) { background: none; }
          .detail-entry-actions .contact-shortcut :global(svg), .detail-entry-actions > :global(.btn-base[data-variant="secondary"] svg) { display: none; }
          .placeholder-icon { width: 96px; height: 96px; }
          .info-card, .owner-panel, .detail-section { padding: var(--sp-3); border-radius: var(--r-md); }
          .pet-facts > div { grid-template-columns: minmax(76px, .75fr) minmax(0, 1.25fr); gap: 8px; }
          .owner-actions { grid-template-columns: 1fr; }
          .owner-actions :global(.btn-base) { width: 100%; }
          .owner-actions :global(.btn-base:last-child:nth-child(3)) { grid-column: auto; }
          .detail-section { margin-top: var(--sp-4); }
        }
        @media (max-width: 430px) {
          .detail-entry-actions > :global(.btn-base svg) { display: none; }
          .detail-entry-actions > :global(.btn-base), .detail-entry-actions .contact-shortcut { padding-inline: var(--sp-1); }
        }
        @media (max-width: 340px) {
          .detail-entry-actions > :global(.btn-base), .detail-entry-actions .contact-shortcut { font-size: var(--text-xs); }
        }
      `}</style>
    </div>
  );
}
