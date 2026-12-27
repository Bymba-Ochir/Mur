'use client';
import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, Ref } from 'react';
import Image from 'next/image';
import { compressImage } from '../lib/imageCompress';
import { SIGHTING_PHOTO_LIMIT, SIGHTING_PHOTO_TYPES } from '../lib/sightingPhoto';
import { createGuestSighting, createSighting } from '../lib/sightingService';
import { getConsentStatus } from '../lib/analyticsConsent';
import GuestSightingChallenge from './GuestSightingChallenge';
import type { SightingFeed } from '../lib/useSightingFeed';
import { sightingMapPinId } from '../lib/sightingPresentation';
import { dateTimeFormat, dateTimeInputMinutesAgo, EMPTY_DATE_TIME, parseDateTimeInput } from '../lib/dateTime';
import { relativeTime } from '../lib/relativeTime';
import { useToast } from './Toast';
import Button from './ui/Button';
import DateTimeField from './ui/DateTimeField';
import LocationMap from './LocationMap';
import { useLanguage } from '../lib/i18n';
import { getErrorMessage } from '../lib/utils';
import { useAuth } from '../lib/useAuth';
import Icon from './ui/icons';
import { createIdempotencyKey } from '../lib/idempotency';
import { usePetLocation } from '../lib/usePetLocation';

export type SightingsFormHandle = { open: () => void };

type MapPoint = { lat: number; lng: number };

const TIME_CHOICES = [
  { value: 'now', label: 'sightings_time_now' },
  { value: 'hour', label: 'sightings_time_hour' },
  { value: 'today', label: 'sightings_time_today' },
  { value: 'other', label: 'sightings_time_other' },
] as const;
type TimeChoice = typeof TIME_CHOICES[number]['value'];

// Leaves room for the "seen today" sentence within the 1000 characters the server accepts.
const NOTE_LIMIT = 950;
type SightingFeedProps = {
  petId: string;
  resolved: boolean;
  guestSiteKey?: string;
  initialCenter?: MapPoint | null;
  feed: SightingFeed;
  onShowOnMap: (pinId: string) => void;
  ownerPanel?: ReactNode;
  ref?: Ref<SightingsFormHandle>;
};

function subscribeToHash(change: () => void) {
  window.addEventListener('hashchange', change);
  return () => window.removeEventListener('hashchange', change);
}

function isGuestInboxLink() {
  return window.location.hash === '#guest-sightings';
}

export default function SightingsList(props: SightingFeedProps) {
  return <SightingFormAndList key={props.petId} {...props} />;
}

function SightingFormAndList({ petId, resolved, guestSiteKey, initialCenter, feed, onShowOnMap, ownerPanel, ref }: SightingFeedProps) {
  const showToast = useToast();
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const { sightings, load, loadMore, loadError, hasMore, loadingMore } = feed;
  const [message, setMessage] = useState('');
  const [place, setPlace] = useState('');
  const [observedAt, setObservedAt] = useState(EMPTY_DATE_TIME);
  const [timeChoice, setTimeChoice] = useState<TimeChoice | null>(null);
  const [needsDetail, setNeedsDetail] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const submitKey = useRef<string | null>(null);
  const countedGuestOpen = useRef(false);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const guest = !user && Boolean(guestSiteKey);
  const [ownerView, setOwnerView] = useState<boolean | null>(null);
  const notificationLink = useSyncExternalStore(subscribeToHash, isGuestInboxLink, () => false);
  const showInbox = Boolean(ownerPanel && (ownerView ?? notificationLink));

  // With nothing reported yet, the button beside the photo is the only one needed.
  const showToggle = !resolved && (showForm || sightings.length > 0 || !(user || guest));

  const headingRef = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Opens the map so the detected point can be checked and moved.
  const location = usePetLocation(() => { submitKey.current = null; setShowPicker(true); }, 'sightings_location_failed');
  const pin = location.coords;

  function openForm() {
    if (resolved) return false;
    if (!user && !guest) {
      showToast(t('sightings_login'), 'error');
      return false;
    }
    if (!showForm && guest && !countedGuestOpen.current && getConsentStatus() === 'accepted') {
      countedGuestOpen.current = true;
      void fetch('/api/sightings/guest', { method: 'PATCH', keepalive: true }).catch(() => undefined);
    }
    setOwnerView(false);
    setShowForm(true);
    return true;
  }

  function toggleForm() {
    if (showForm && !showInbox) {
      setChallengeToken(null);
      location.cancelLocation();
      setShowForm(false);
      if (!sightings.length) headingRef.current?.focus();
    } else {
      openForm();
    }
  }

  useImperativeHandle(ref, () => ({
    open() {
      if (openForm()) setFocusRequest(request => request + 1);
    },
  }));
  // Runs after the form is on the page, however long that render takes.
  useEffect(() => {
    if (!focusRequest) return;
    formRef.current?.scrollIntoView({ block: 'start' });
    formRef.current?.focus({ preventScroll: true });
  }, [focusRequest]);
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [allowPublicPhoto, setAllowPublicPhoto] = useState(false);
  const previewUrl = photo?.preview;

  useEffect(() => {
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  }, [previewUrl]);

  async function selectPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || preparingPhoto || submitting) return;
    if (!SIGHTING_PHOTO_TYPES.some(type => type === file.type) || !file.size || file.size > 10 * 1024 * 1024) {
      showToast(t('sightings_photo_invalid'), 'error');
      return;
    }
    setPreparingPhoto(true);
    try {
      const prepared = await compressImage(file);
      if (prepared.size > SIGHTING_PHOTO_LIMIT) throw new Error('Photo too large after compression');
      submitKey.current = null;
      setAllowPublicPhoto(false);
      setPhoto({ file: prepared, preview: URL.createObjectURL(prepared) });
    } catch {
      showToast(t('sightings_photo_invalid'), 'error');
    } finally {
      setPreparingPhoto(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (resolved || submitting || preparingPhoto || location.locating || (!user && (!guest || !challengeToken))) return;
    const note = message.trim();
    const missing = !note && !place.trim() && !pin && !photo;
    setNeedsDetail(missing);
    if (missing) return;
    if (Boolean(observedAt.date) !== Boolean(observedAt.time)) {
      showToast(t('date_time_incomplete'), 'error');
      return;
    }
    const observed = parseDateTimeInput(observedAt);
    if (observed && (!Number.isFinite(observed.getTime()) || observed.getTime() > Date.now())) {
      showToast(t('sightings_time_invalid'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      const key = submitKey.current ?? createIdempotencyKey();
      submitKey.current = key;
      const details = {
        // "Today" has no exact time, so it is written down instead of stored as one.
        message: [note, timeChoice === 'today' && t('sightings_note_today')].filter(Boolean).join('\n') || t('sightings_note_default'),
        place, lat: pin?.lat ?? null, lng: pin?.lng ?? null,
        sightedAt: observed?.toISOString() ?? null,
      };
      if (guest && challengeToken) await createGuestSighting(petId, details, key, challengeToken, photo?.file, allowPublicPhoto);
      else await createSighting(petId, details, key, photo?.file);
      submitKey.current = null;
      setMessage('');
      setPlace('');
      setObservedAt(EMPTY_DATE_TIME);
      setTimeChoice(null);
      location.reset();
      setPhoto(null);
      setAllowPublicPhoto(false);
      setShowPicker(false);
      setShowForm(false);
      if (!guest) await load();
      showToast(t(guest ? 'guest_sighting_thanks' : 'sightings_thanks'), 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      if (guest) {
        setChallengeToken(null);
        setChallengeAttempt(current => current + 1);
      }
      setSubmitting(false);
    }
  }

  function pickLocation(value: MapPoint | null) {
    submitKey.current = null;
    location.setCoords(value);
  }

  function chooseTime(choice: TimeChoice) {
    submitKey.current = null;
    const next = timeChoice === choice ? null : choice;
    setTimeChoice(next);
    // The database refuses a time later than its own clock, and a phone clock can run slightly ahead.
    const minutesAgo = next === 'now' ? 2 : next === 'hour' ? 60 : null;
    setObservedAt(minutesAgo === null ? EMPTY_DATE_TIME : dateTimeInputMinutesAgo(minutesAgo));
  }

  const formatSeenTime = dateTimeFormat(lang);

  return (
    <section className="sightings-section" aria-labelledby="sightings-heading">
      <div className="sightings-header">
        <h2 id="sightings-heading" ref={headingRef} tabIndex={-1}>
          {t('sightings_heading')} ({sightings.length}{hasMore ? '+' : ''})
        </h2>
        {showToggle && (
          <button
            onClick={toggleForm}
            className="sighting-toggle"
            aria-expanded={showForm && !showInbox}
            aria-controls="sighting-form"
          >
            {showForm && !showInbox ? t('sightings_close') : t('sightings_add')}
          </button>
        )}
      </div>

      {ownerPanel && <div className="sighting-views" role="group" aria-label={t('sightings_views_label')}>
        <Button variant="ghost" size="sm" aria-pressed={!showInbox}
          aria-controls="sightings-public-panel" onClick={() => setOwnerView(false)}>{t('sightings_public_tab')}</Button>
        <Button variant="ghost" size="sm" aria-pressed={showInbox}
          aria-controls="sightings-owner-panel" onClick={() => setOwnerView(true)}>{t('guest_sighting_inbox')}</Button>
      </div>}
      {ownerPanel && <div id="sightings-owner-panel" hidden={!showInbox}>{showInbox && ownerPanel}</div>}
      <div id="sightings-public-panel" hidden={showInbox}>

      {loadError && <div role="alert" className="sighting-error"><Icon name="alert" size={16} aria-hidden="true" /><span>{loadError || t('sightings_load_error')}</span><button type="button" onClick={() => void load()}>{t('sightings_retry')}</button></div>}

      {!resolved && showForm && (
        <form id="sighting-form" ref={formRef} tabIndex={-1} aria-label={t('sightings_message_label')} onSubmit={handleSubmit} className="sighting-form">
          {guest && <p className="sighting-privacy">
            <Icon name="lock" size={16} />
            <span>{t('guest_sighting_privacy')}</span>
          </p>}
          <div className="sighting-question" role="group" aria-labelledby="sighting-where">
            <h3 id="sighting-where">{t('sightings_where')}</h3>
            <div className="sighting-choices place-choices">
              <button type="button" className="sighting-choice" disabled={submitting || location.locating} aria-busy={location.locating} onClick={location.handleUseLocation}>
                <Icon name="pin" size={18} aria-hidden="true" />{t(location.locating ? 'locate_loading' : 'sightings_here')}
              </button>
              <button type="button" className="sighting-choice" aria-expanded={showPicker} aria-controls="sighting-picker" onClick={() => setShowPicker(value => !value)}>
                <Icon name="search" size={18} aria-hidden="true" />{t(showPicker ? 'sightings_map_hide' : 'sightings_map_pick')}
              </button>
            </div>
            {pin && <div className="sighting-tools">
              <span className="sighting-hint" role="status">{t('sightings_map_selected')}</span>
              <Button variant="ghost" size="sm" onClick={() => pickLocation(null)}>{t('sightings_map_clear')}</Button>
            </div>}
            <div id="sighting-picker" hidden={!showPicker}>
              {showPicker && <>
                <p className="sighting-hint map-hint">{t(guest ? 'guest_sighting_map_hint' : 'sightings_map_hint')}</p>
                <LocationMap lat={pin?.lat} lng={pin?.lng} initialCenter={initialCenter} editable markerVariant="sighting" onPick={pickLocation} label={t('map_label')} />
              </>}
            </div>
            <div className="sighting-field">
              <label htmlFor="sighting-place">{t('sightings_place_or')}</label>
              <input id="sighting-place" className="field" value={place} onChange={(e) => { submitKey.current = null; setPlace(e.target.value); }} placeholder={t('sightings_place_placeholder')} maxLength={300} />
            </div>
          </div>
          <div className="sighting-question" role="group" aria-labelledby="sighting-when">
            <h3 id="sighting-when">{t('sightings_when')}</h3>
            <div className="sighting-choices">
              {TIME_CHOICES.map(({ value, label }) => (
                <button key={value} type="button" className="sighting-choice" aria-pressed={timeChoice === value} onClick={() => chooseTime(value)}>{t(label)}</button>
              ))}
            </div>
            {timeChoice === 'other' && <DateTimeField id="sighting" label={t('sightings_time_label')} value={observedAt}
              onChange={value => { submitKey.current = null; setObservedAt(value); }} />}
          </div>
          <div className="sighting-question">
            <label className="sighting-choice sighting-photo-picker">
              <input id="sighting-photo" type="file" accept={SIGHTING_PHOTO_TYPES.join(',')}
                aria-label={t('sightings_photo_optional')} disabled={submitting || preparingPhoto} onChange={selectPhoto} />
              <Icon name="camera" size={18} aria-hidden="true" />{t('sightings_photo_optional')}
            </label>
            {preparingPhoto && <p className="sighting-hint" role="status">{t('photo_optimizing')}</p>}
            {photo && <div className="sighting-photo-preview">
              <Image src={photo.preview} alt={t('sightings_photo_alt')} width={112} height={84} unoptimized />
              <Button variant="ghost" size="sm" disabled={submitting || preparingPhoto}
                onClick={() => { submitKey.current = null; setPhoto(null); setAllowPublicPhoto(false); }}>{t('photo_remove')}</Button>
            </div>}
            {guest && photo && <label className="sighting-photo-consent">
              <input type="checkbox" checked={allowPublicPhoto} disabled={submitting} onChange={event => {
                submitKey.current = null;
                setAllowPublicPhoto(event.currentTarget.checked);
              }} />
              {t('guest_sighting_photo_consent')}
            </label>}
            <div className="sighting-field">
              <label htmlFor="sighting-message">{t('sightings_note_label')}</label>
              <textarea id="sighting-message" className="field" value={message} onChange={(e) => { submitKey.current = null; setMessage(e.target.value); }} placeholder={t('sightings_placeholder')} maxLength={NOTE_LIMIT} rows={2} />
            </div>
          </div>
          {guest && guestSiteKey && <GuestSightingChallenge key={challengeAttempt} siteKey={guestSiteKey} onToken={setChallengeToken} />}
          {needsDetail && <p className="sighting-needed" role="alert"><Icon name="alert" size={16} aria-hidden="true" />{t('sightings_need_detail')}</p>}
          <div className="sighting-submit">
            <Button type="submit" disabled={submitting || preparingPhoto || location.locating || (guest && !challengeToken)} aria-busy={submitting} variant="primary">
              {submitting ? t('sightings_submitting') : t(guest ? 'guest_sighting_submit' : 'sightings_submit')}
            </Button>
          </div>
        </form>
      )}

      {sightings.length === 0 ? (
        <p className="sightings-empty">{t('sightings_none')}</p>
      ) : (
        <div className="sighting-list">
          {sightings.map((s) => {
            const pinId = sightingMapPinId(s);
            return (
              <article key={s.id} className="sighting-item">
                <div className="sighting-copy">
                  <p>{s.guestReport ? t('guest_sighting_public') : s.message}</p>
                  <p className="sighting-meta">
                    {s.place && <span><Icon name="pin" size={12} aria-hidden="true" /> {s.place}</span>}
                    {s.sightedAt && <span><Icon name="calendar" size={12} aria-hidden="true" /> {t('sightings_time_seen')} <time dateTime={s.sightedAt}>{formatSeenTime.format(new Date(s.sightedAt))}</time></span>}
                    <span>{t('sightings_time_posted')} <time dateTime={s.createdAt}>{relativeTime(s.createdAt, lang)}</time></span>
                  </p>
                  {pinId && <div className="sighting-item-map">
                    <Button size="sm" variant="ghost" onClick={() => onShowOnMap(pinId)}>
                      <Icon name="pin" size={16} aria-hidden="true" /> {t('sightings_map_show')}
                    </Button>
                  </div>}
                </div>
                {s.photoUrl && <a className="sighting-photo" href={s.photoUrl} target="_blank" rel="noopener noreferrer">
                  <Image src={s.photoUrl} alt={t('sightings_photo_alt')} width={132} height={99} loading="lazy" unoptimized />
                </a>}
              </article>
            );
          })}
        </div>
      )}
      {hasMore && <Button type="button" variant="ghost" onClick={() => void loadMore()} disabled={loadingMore} aria-busy={loadingMore}>
        {loadingMore ? t('sightings_loading_more') : t('sightings_load_more')}
      </Button>}
      </div>
      <style jsx>{`
        .sightings-section { margin-top:var(--sp-5); padding:var(--sp-4); background:var(--surface-2); border:1px solid var(--border-subtle); border-radius:var(--r-md); }
        .sightings-header { display:flex; align-items:center; justify-content:space-between; gap:var(--sp-3); margin-bottom:var(--sp-3); }
        .sightings-header h2 { font-size:var(--text-lg); font-weight:600; }
        .sighting-views { display:flex; flex-wrap:wrap; gap:var(--sp-2); margin-bottom:var(--sp-3); padding-bottom:var(--sp-3); border-bottom:1px solid var(--border-subtle); }
        .sighting-toggle {
          min-height: var(--touch-target); padding: 4px 12px; color: var(--text-primary); background: var(--surface-2);
          border: 1px solid var(--border-subtle); border-radius: var(--r-md); font: 600 var(--text-base) var(--font-body); cursor: pointer;
        }
        .sighting-toggle:hover, .sighting-views :global([aria-pressed="true"]) { background: var(--surface-3); border-color: var(--border-strong); }
        .sighting-error { display:flex; align-items:center; gap:var(--sp-2); margin-bottom:var(--sp-3); padding:var(--sp-2) var(--sp-3); color:var(--alert); background:color-mix(in srgb,var(--alert) 8%,var(--surface-2)); border-radius:var(--r-md); font-size:var(--text-xs); }
        .sighting-error span { flex:1; }
        .sighting-error button { min-height:var(--touch-target); padding:0 var(--sp-3); color:var(--alert); background:none; border:1px solid currentColor; border-radius:var(--r-md); font:600 var(--text-xs) var(--font-body); cursor:pointer; }
        .sighting-photo-consent { display:flex; align-items:flex-start; gap:var(--sp-2); cursor:pointer; }
        .sighting-photo-consent input { flex:none; margin-top:3px; }
        .sighting-form { grid-template-columns: minmax(0, 1fr); scroll-margin-top:calc(var(--nav-h) + 24px); display:grid; gap:16px; margin-bottom:16px; padding-bottom:16px; border-bottom:1px solid var(--border-subtle); }
        .sighting-field { display:grid; gap:4px; min-width:0; }
        .sighting-privacy { display:flex; align-items:flex-start; gap:8px; padding:12px; border-radius:var(--r-sm); background:var(--surface-3); color:var(--text-secondary); font-size:var(--text-base); }
        .sighting-privacy :global(svg) { flex:none; margin-top:2px; }
        .sighting-question { display:grid; gap:var(--sp-2); min-width:0; }
        .sighting-question h3 { margin:0; color:var(--text-primary); font-size:var(--text-base); font-weight:600; }
        .sighting-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--sp-2); }
        @media (max-width: 374px) { .place-choices { grid-template-columns:minmax(0,1fr); } }
        .sighting-form .sighting-choice { display:flex; align-items:center; justify-content:center; gap:var(--sp-2); min-height:48px; padding:6px 12px; color:var(--text-primary); background:var(--surface-2); border:1px solid var(--field-border); border-radius: var(--r-md); font:600 var(--text-base)/1.3 var(--font-body); cursor:pointer; }
        .sighting-choice :global(svg) { flex:none; }
        .sighting-choice:hover { background:var(--surface-3); }
        .sighting-choice:focus-visible { outline:2px solid var(--border-focus); outline-offset:2px; }
        .sighting-choice:disabled { opacity:.6; cursor:wait; }
        .sighting-form .sighting-choice[aria-pressed="true"] { color:#fff; background:var(--primary-dark); border-color:var(--primary-dark); }
        .sighting-needed { display:flex; align-items:flex-start; gap:var(--sp-2); margin:0; color:var(--danger); font-size:var(--text-base); font-weight:600; }
        .sighting-needed :global(svg) { flex:none; margin-top:2px; }
        .sighting-photo-picker { position:relative; }
        .sighting-photo-picker input { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
        .sighting-photo-picker:focus-within { outline:2px solid var(--border-focus); outline-offset:2px; }
        .sighting-photo-picker:has(input:disabled) { opacity:.55; cursor:not-allowed; }
        .sighting-submit { display:flex; justify-content:flex-end; margin-top:var(--sp-1); }
        .sighting-tools :global(.btn-base) { min-height:var(--touch-target); border-radius: var(--r-md); color:var(--text-primary); }
        .sighting-submit :global(.btn-base) { background:var(--primary-dark); box-shadow:none; border-radius: var(--r-md); }
        .sighting-form label { color:var(--text-secondary); font-size:var(--text-xs); font-weight:600; }
        .sighting-form textarea { min-height:64px; resize:vertical; }
        .sighting-form input { min-width:0; }
        :global([data-theme="dark"]) .sighting-form :global(input:is([type="date"], [type="time"])) { color-scheme:dark; }
        .sighting-tools { display:flex; align-items:center; flex-wrap:wrap; gap:var(--sp-2); }
        .sighting-hint { color:var(--text-secondary); font-size:var(--text-xs); }
        .map-hint { margin-bottom:var(--sp-2); }
        .sighting-item-map { margin-top:var(--sp-2); }
        .sighting-photo-preview { display:flex; flex-wrap:wrap; gap:var(--sp-2); align-items:center; }
        .sighting-photo { display:block; width:clamp(72px, 16vw, 132px); }
        .sighting-photo :global(img) { display:block; width:100%; height:auto; aspect-ratio:4/3; object-fit:cover; border-radius:var(--r-sm); }
        .sighting-photo-preview :global(img) { display:block; max-width:100%; height:auto; border-radius:var(--r-sm); }
        .sightings-empty { margin:0; padding:var(--sp-2) 0; color:var(--text-secondary); font-size:var(--text-base); }
        .sighting-list { display:grid; gap:var(--sp-2); }
        .sighting-item { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:var(--sp-3); padding:var(--sp-3); border:1px solid var(--border-subtle); border-radius:var(--r-md); }
        .sighting-copy > p:first-child { color:var(--text-primary); font-size:var(--text-base); line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
        .sighting-meta { display:flex; align-items:center; gap:var(--sp-3); flex-wrap:wrap; margin-top:var(--sp-2); color:var(--text-secondary); font-size:var(--text-xs); }
        .sighting-meta span { display:inline-flex; align-items:center; gap:var(--sp-1); }
        @media (max-width:560px) {
          .sightings-section { margin-top:16px; padding:12px; border-radius:var(--r-md); }
          .sightings-header { gap:8px; }
          .sighting-toggle { flex-shrink:0; }
          .sighting-submit :global(.btn-base) { width:100%; }
        }
      `}</style>
    </section>
  );
}
