'use client';
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { DISTRICTS, type District } from '../lib/districts';
import { DISTRICT_COORDS } from '../lib/districtCoords';
import { useLanguage } from '../lib/i18n';
import Button from './ui/Button';
import Icon from './ui/icons';
import ShareButtons from './ShareButtons';
import LocationMap from './LocationMap';
import PetPreviewCard from './PetPreviewCard';
import PawTrail from './PawTrail';
import PetIcon from './PetIcon';
import { MAX_REPORT_PHOTOS, usePhotoUpload, usePetLocation, usePetSubmit, TYPE_VALUES } from '../lib/usePetForm';
import type { PetFormData } from '../lib/usePetForm';
import type { MyPet, PetStatus, PetType } from '../lib/types';
import MyPetReportPicker from './MyPetReportPicker';
import BreedSelect from './BreedSelect';
import FieldHint from './ui/FieldHint';
import PublicPlaceHint from './ui/PublicPlaceHint';
import AuthRequired from './AuthRequired';
import LoginModal from './LoginModal';
import PhonePrivacyField from './PhonePrivacyField';
import { useAuth } from '../lib/useAuth';
import { googleLoginEnabled } from '../lib/supabaseClient';
import { usePetDraft } from '../lib/usePetDraft';
import { GUEST_DRAFT_ID, type PetDraft } from '../lib/petDraftStorage';
import { isInAppBrowser } from '../lib/inAppBrowser';
import { loadMyPetPhotoFile } from '../lib/myPetPhoto';

type FieldErrors = Partial<Record<'type' | 'color' | 'district' | 'place' | 'phone', string>>;

function subscribeToConnection(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

const neverChanges = () => () => {};

/**
 * Everyone else fills the report first and signs in to publish. A draft cannot follow a person from
 * Facebook's browser to Chrome, and "my pets" belongs to an account, so these two sign in first.
 */
function signInComesFirst() {
  return isInAppBrowser(navigator.userAgent) || new URLSearchParams(window.location.search).has('myPetId');
}

export default function PetForm({ status }: { status: PetStatus }) {
  const { lang, t } = useLanguage();
  const { user, loading } = useAuth();
  const signInFirst = useSyncExternalStore(neverChanges, signInComesFirst, () => false);
  const lost = status === 'lost';
  const needs = [
    { step: t('form_step_info'), text: t('report_need_info') },
    { step: t('form_step_location'), text: t(lost ? 'report_need_lost_place' : 'report_need_found_place') },
    { step: t('form_step_contact'), text: t('report_need_contact') },
  ];
  const reportForm = <ReportForm key={`${user?.id ?? GUEST_DRAFT_ID}:${status}`} status={status} userId={user?.id ?? null} />;
  return (
    <div className="page-shell">
      <header className="report-header">
        {!lost && <p className="report-type">{t('report_found_eyebrow')}</p>}
        <h1>{t(lost ? 'report_lost_title' : 'report_found_title')}</h1>
        <p className="report-intro">{t(lost ? 'report_lost_desc' : 'report_found_desc')}</p>
      </header>
      {!user && !loading && !signInFirst ? reportForm : <AuthRequired
        title={lang === 'mn' ? 'Зар оруулахын тулд нэвтэрнэ үү' : 'Sign in to create a report'}
        description={t('report_login_desc')}
        details={<ol className="report-needs">{needs.map(({ step, text }) => <li key={step}><strong>{step}</strong><span>{text}</span></li>)}</ol>}
        loginLabel={googleLoginEnabled ? t('login_google_continue') : undefined}
        icon={<Icon name="lock" size={28} />}
      >
        {reportForm}
      </AuthRequired>}
      <style jsx>{`
        .report-header { padding-bottom:16px; margin-bottom:20px; border-bottom:1px solid var(--border-subtle); }
        .report-type { color:var(--text-secondary); font-size:var(--text-xs); font-weight:600; }
        .report-header h1 { margin:4px 0 8px; font-size:clamp(1.625rem, 4vw, 2.375rem); line-height:1.2; font-weight:700; }
        .report-intro { max-width:60ch; color:var(--text-secondary); font-size:var(--text-sm); }
        .report-needs { display:grid; gap:var(--sp-3); width:min(100%, 26rem); margin:var(--sp-2) 0; padding:0; list-style:none; counter-reset:need; text-align:start; }
        .report-needs li { display:grid; grid-template-columns:28px minmax(0, 1fr); column-gap:var(--sp-3); counter-increment:need; font-size:var(--text-sm); line-height:1.45; }
        .report-needs li::before { content:counter(need); grid-row:span 2; display:grid; place-items:center; width:28px; height:28px; color:var(--field-label); background:color-mix(in srgb, var(--field-label) 12%, var(--card)); border-radius:50%; font-weight:700; }
        .report-needs strong { color:var(--text-primary); }
        .report-needs span { grid-column:2; }
        @media (max-width:640px) { .page-shell :global(.state-panel__icon) { display:none; } }
      `}</style>
    </div>
  );
}

/** `userId` is null until the person signs in; everything except publishing works without it. */
function ReportForm({ status, userId }: { status: PetStatus; userId: string | null }) {
  const { t } = useLanguage();
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);
  const [showMap, setShowMap] = useState(false);
  const steps = [t('form_step_info'), t('form_step_location'), t('form_step_contact')];
  const typeLabels: Record<PetType, string> = { 'Нохой': t('type_dog'), 'Муур': t('type_cat'), 'Бусад': t('type_other') };
  const [step, setStep] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ target: keyof FieldErrors | 'heading' } | null>(null);
  const [savedPhotoError, setSavedPhotoError] = useState(false);
  const [signedInWithReport, setSignedInWithReport] = useState(false);
  const [login, setLogin] = useState<'closed' | 'saved' | 'unsaved'>('closed');
  const [form, setForm] = useState<PetFormData>({
    name: '', type: '', breed: '', color: '', place: '', district: '', phone: '', phoneHidden: false, hasReward: false, reward: '',
  });

  const photo = usePhotoUpload();
  const manualDistrict = useRef(false);
  const [districtView, setDistrictView] = useState<District | null>(null);
  const location = usePetLocation((district) => {
    setDistrictView(null);
    if (manualDistrict.current) return;
    setForm(current => ({ ...current, district: district ?? '' }));
    if (district) clearError('district');
  });

  function selectDistrict(district: District, manual: boolean) {
    location.cancelLocation();
    manualDistrict.current = manual;
    setDistrictView(manual ? district : null);
    setForm(current => ({ ...current, district }));
    clearError('district');
  }
  const { coords, districtGuess } = location;

  useEffect(() => {
    if (!focusRequest) return;
    const selector = focusRequest.target === 'heading' ? '#pet-step-heading' : `#pet-${focusRequest.target}`;
    formRef.current?.querySelector<HTMLElement>(selector)?.focus();
  }, [focusRequest]);

  function changeStep(nextStep: number) {
    if (location.locating) location.cancelLocation();
    setStep(nextStep);
    setFocusRequest({ target: 'heading' });
  }

  function resetAll() {
    setForm({ name: '', type: '', breed: '', color: '', place: '', district: '', phone: '', phoneHidden: false, hasReward: false, reward: '' });
    setStep(0);
    setShowMap(false);
    setFieldErrors({});
    setSavedPhotoError(false);
    setSignedInWithReport(false);
    photo.reset();
    manualDistrict.current = false;
    setDistrictView(null);
    location.reset();
  }

  // Persist the original draft IDs (photo 0, details 1, location 2, contact 3).
  // Both of the first two IDs now reopen the combined details step.
  const snapshot = useMemo(() => ({ form, step: step === 0 ? 0 : step + 1, photos: photo.photoFiles, coords: location.coords }), [form, step, photo.photoFiles, location.coords]);
  const draft = usePetDraft(userId ?? GUEST_DRAFT_ID, status, snapshot, claimed => {
    restoreDraft(claimed);
    setSignedInWithReport(true);
  });
  const submit = usePetSubmit({
    userId: userId ?? '', status, form, checking: userId !== null && step === 2 && online && !draft.pending, photoFiles: photo.photoFiles, coords: location.coords,
    onAttempt: draft.saveAttempt,
    onSuccess: async () => { await draft.clear(); resetAll(); },
  });

  function resumeDraft() {
    const saved = draft.resume();
    if (saved) restoreDraft(saved);
  }

  async function resumeGuestDraft() {
    const saved = await draft.resumeGuest();
    if (saved) restoreDraft(saved);
  }

  function restoreDraft(saved: PetDraft) {
    // Older drafts could have the default district without an explicit selection.
    const needsDistrict = saved.version === 1 && saved.form.district === 'Баянзүрх' && !saved.attempt;
    setForm(needsDistrict ? { ...saved.form, district: '' } : saved.form);
    const restoredStep = Math.max(0, saved.step - 1);
    changeStep(needsDistrict ? Math.min(restoredStep, 1) : restoredStep);
    manualDistrict.current = !needsDistrict && Boolean(saved.form.district);
    setDistrictView(!saved.coords && manualDistrict.current ? saved.form.district || null : null);
    location.setCoords(saved.coords);
    photo.restore(saved.photos);
    submit.restoreAttempt(saved.attempt);
  }

  function selectMyPet(pet: MyPet) {
    setForm(current => ({ ...current, name: pet.name,
      type: TYPE_VALUES.includes(pet.type as PetType) ? pet.type as PetType : 'Бусад',
      breed: pet.breed ?? '', color: current.color.trim() ? current.color : pet.markings || '' }));
    if (pet.markings?.trim()) clearError('color');
    setSavedPhotoError(false);
    if (pet.photoUrl) void photo.importSavedPhoto(() => loadMyPetPhotoFile(pet.photoUrl!, userId!)).catch(() => setSavedPhotoError(true));
  }

  function clearError(name: keyof FieldErrors) {
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  function handleChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }) as PetFormData);
    if (name === 'color' || name === 'district' || name === 'place') clearError(name);
  }

  function validateStep(targetStep: number) {
    const errors: FieldErrors = {};
    if (targetStep === 0 && !form.type) errors.type = t('form_type_required');
    if (targetStep === 0 && !form.color.trim()) errors.color = t('form_color_required');
    if (targetStep === 1) {
      if (!form.district) errors.district = t('form_district_required');
      if (!form.place.trim()) errors.place = t('form_place_required');
    }
    if (targetStep === 2 && !form.phoneHidden && !/^\d{8}$/.test(form.phone)) errors.phone = t('form_phone_invalid');
    setFieldErrors(errors);
    const firstError = (Object.keys(errors) as (keyof FieldErrors)[])[0];
    if (firstError) setFocusRequest({ target: firstError });
    return !firstError;
  }

  function goNext() {
    if (!validateStep(step)) return;
    changeStep(Math.min(step + 1, steps.length - 1));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (photo.compressing || submit.submitting || (!online && step === 2)) { event.preventDefault(); return; }
    if (step < 2) { event.preventDefault(); goNext(); return; }
    if (!form.type || !form.color.trim()) { event.preventDefault(); setStep(0); validateStep(0); return; }
    if (!form.district || !form.place.trim()) { event.preventDefault(); setStep(1); validateStep(1); return; }
    if (!validateStep(2)) {
      event.preventDefault();
      return;
    }
    if (!userId) {
      event.preventDefault();
      // Google opens in this tab, so the report must be on the device before the page is left.
      void draft.saveNow().then(saved => setLogin(saved ? 'saved' : 'unsaved'));
      return;
    }
    void submit.handleSubmit(event);
  }

  function addAnother() {
    submit.reset();
    resetAll();
    draft.restart();
    setFocusRequest({ target: 'heading' });
  }

  if (submit.done && submit.newPetId) {
    const petPath = `/pets/${submit.newPetId}`;
    const petUrl = typeof window !== 'undefined' ? new URL(petPath, window.location.origin).href : '';
    return (
      <section className="success-box" role="status" aria-labelledby="report-success-title">
        <span className="success-icon" aria-hidden="true"><Icon name="check" size={28} /></span>
        <h2 id="report-success-title">{t('report_published')}</h2>
        <p>{t('success_msg')}</p>
        <Button as="link" href={petPath} variant="primary" className="view-post">{t('report_view_post')}<Icon name="arrowRight" size={16} /></Button>
        <ShareButtons url={petUrl} title={status === 'lost' ? t('report_lost_eyebrow') : t('report_found_eyebrow')} />
        <Button variant="secondary" onClick={addAnother} className="add-another">{t('add_another')}</Button>
        <style jsx>{`
          .success-box { max-width: 38rem; margin-inline: auto; padding: var(--sp-7); color: var(--ink); background: var(--success-bg); border: 1px solid color-mix(in srgb, var(--success) 30%, transparent); border-radius: var(--r-xl); text-align: center; box-shadow: var(--shadow-sm); }
          .success-icon { display: grid; place-items: center; width: 3rem; height: 3rem; margin: 0 auto var(--sp-3); color: var(--success); background: var(--card); border-radius: 50%; }
          h2 { margin: 0 0 var(--sp-2); font-family: var(--font-heading); font-size: var(--text-xl); }
          p { margin: 0 0 var(--sp-5); color: var(--muted); }
          .success-box :global(.view-post) { margin-bottom: var(--sp-4); }
          .success-box :global(.add-another) { margin-top: var(--sp-4); }
          @media (max-width: 640px) { .success-box { padding: var(--sp-5); border-radius: var(--r-lg); } }
        `}</style>
      </section>
    );
  }

  if (draft.phase === 'loading') return <div className="state-panel" role="status">{t('form_draft_loading')}</div>;
  if (draft.guest) return (
    <section className="state-panel" aria-labelledby="draft-heading">
      <h2 id="draft-heading">{t('form_draft_two_title')}</h2>
      <p>{t('form_draft_two_hint')}</p>
      {draft.error && <p role="alert">{t(draft.error)}</p>}
      <div className="quick-actions">
        <Button onClick={() => void resumeGuestDraft()}>{t('form_draft_use_new')}</Button>
        <Button variant="ghost" onClick={resumeDraft}>{t('form_draft_use_old')}</Button>
      </div>
    </section>
  );
  if (draft.pending) return (
    <section className="state-panel" aria-labelledby="draft-heading">
      <span className="state-panel__icon"><Icon name="pencil" size={28} /></span>
      <h2 id="draft-heading">{t('form_draft_title')}</h2>
      <p>{t(userId ? 'form_draft_hint' : 'form_draft_hint_guest')}</p>
      {draft.error && <p role="alert">{t(draft.error)}</p>}
      <div className="quick-actions">
        <Button onClick={resumeDraft}>{t('form_draft_resume')}</Button>
        <Button variant="ghost" onClick={() => void draft.discard()}>{t('form_draft_discard')}</Button>
      </div>
    </section>
  );

  return (
    <div className="form-layout">
      <form ref={formRef} onSubmit={handleSubmit} className="pet-form" aria-label={status === 'lost' ? t('form_lost_aria') : t('form_found_aria')}>
        {!online && <p className="connection-warning" role="alert">{t('form_offline')}</p>}
        {step === 0 && !userId && <p className="guest-note"><Icon name="info" size={18} aria-hidden="true" /><span>{t('report_guest_note')}</span></p>}
        {userId && step === 0 && status === 'lost' && <Suspense fallback={null}><MyPetReportPicker onSelect={selectMyPet} /></Suspense>}
        {step === 0 && savedPhotoError && <p className="field-error" role="alert">{t('form_mypet_photo_error')}</p>}
        <PawTrail labels={steps} current={step} ariaLabel={t('form_steps_aria')} />
        <h2 id="pet-step-heading" className="progress-text sr-only" tabIndex={-1}>{step + 1}/{steps.length}: {steps[step]}</h2>

        {step === 0 && (
          <fieldset className="form-step">
            <legend className="sr-only">{steps[0]}</legend>
            <div className="species" role="radiogroup" aria-labelledby="pet-type-label" aria-describedby={fieldErrors.type ? 'pet-type-error' : undefined}>
              <span id="pet-type-label" className="species-label">{t('form_type_question')} *</span>
              <div className="species-options">
                {TYPE_VALUES.map((value, index) => (
                  <label key={value} className="species-option">
                    <input id={index === 0 ? 'pet-type' : undefined} type="radio" name="type" value={value} checked={form.type === value}
                      onChange={() => { setForm(current => ({ ...current, type: value, breed: '' })); clearError('type'); }} />
                    <PetIcon type={value} size={28} />{typeLabels[value]}
                  </label>
                ))}
              </div>
              {fieldErrors.type && <p id="pet-type-error" className="field-error" role="alert"><Icon name="alert" size={16} />{fieldErrors.type}</p>}
            </div>
            {photo.compressing ? (
              <div className="upload-zone processing" role="status">
                <span className="upload-message"><Icon name="sparkles" />{photo.compressStatus || t('photo_optimizing')}</span>
                <Button variant="ghost" size="sm" onClick={() => photo.restore(photo.photoFiles)}>{t('form_cancel_photo')}</Button>
              </div>
            ) : (
              <div className={photo.previews.length ? 'selected-photos' : undefined}>
                {photo.previews.map((preview, index) => (
                  <div key={preview} className="selected-photo">
                    {/* Blob preview-г next/image оновчлох шаардлагагүй. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt={`${t('photo_preview_alt')} ${index + 1}`} />
                    <span className="photo-number">{index + 1}</span>
                    <button type="button" className="photo-remove" onClick={() => photo.removePhoto(index)} aria-label={`${index + 1}: ${t('photo_remove')}`}>
                      <Icon name="close" size={18} />
                    </button>
                  </div>
                ))}
                {photo.previews.length < MAX_REPORT_PHOTOS && (
                  <button type="button" className="upload-zone" onClick={photo.openFilePicker}>
                    <span className="upload-message">
                      <Icon name="camera" size={24} />
                      {photo.previews.length ? t('form_add_photos') : t('photo_upload_action')}
                      <small>{photo.previews.length ? `${photo.previews.length}/${MAX_REPORT_PHOTOS}` : t('photo_hint')}</small>
                    </span>
                  </button>
                )}
              </div>
            )}
            <input id="photo-input" hidden type="file" accept="image/*" multiple onChange={photo.handlePhoto} disabled={photo.compressing || photo.previews.length >= MAX_REPORT_PHOTOS} aria-label={t('photo_label')} />
            <details className="photo-quality">
              <summary className="pq-title">{t('photo_requirements_title')}</summary>
              <FieldHint mn="1–4 зураг сонгоно. Нүүр, бүтэн бие, онцлог шинж болон сүүлд харагдсан орчны зургийг оруулбал танихад хялбар." en="Choose 1–4 photos: face, full body, distinctive markings, and the last-seen area." />
              <ul><li>{t('photo_quality_bright')}</li><li>{t('photo_quality_close')}</li></ul>
              <p className="pq-match">{t('photo_quality_match')}</p>
            </details>

            <label htmlFor="pet-color">{t('color_label')}</label>
            <FieldHint mn="Зүс, толбо, сорви эсвэл хүзүүвчийг бичнэ үү." en="Describe the coat, markings, scars or collar." />
            <input id="pet-color" name="color" value={form.color} onChange={handleChange} placeholder={t('color_placeholder')} required maxLength={100} aria-invalid={Boolean(fieldErrors.color)} aria-describedby={fieldErrors.color ? 'pet-color-error' : undefined} />
            {fieldErrors.color && <p id="pet-color-error" className="field-error" role="alert"><Icon name="alert" size={16} />{fieldErrors.color}</p>}

            <details className="extra-details" open={Boolean(form.name || form.breed)}>
              <summary className="pq-title">{t('form_extra_pet')}</summary>
              <label htmlFor="pet-name">{t('name_label')}</label>
              <FieldHint mn="Хүзүүвч дээр нэр байсан эсвэл нэрийг нь мэддэг бол бичнэ. Заавал биш." en="Enter the name only when known or shown on a tag. Optional." />
              <input id="pet-name" name="name" value={form.name} onChange={handleChange} placeholder={t('name_placeholder')} maxLength={100} />
              <label htmlFor="pet-breed">{t('breed_label')}</label>
              <FieldHint mn="Эргэлзэж байвал “Тодорхойгүй” эсвэл “Холимог үүлдэр” сонгоно." en="Choose Unknown or Mixed breed when unsure." />
              <BreedSelect id="pet-breed" type={form.type || 'Бусад'} value={form.breed} onChange={(breed) => setForm((current) => ({ ...current, breed }))} />
            </details>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="form-step">
            <legend className="sr-only">{steps[1]}</legend>
            <button type="button" onClick={location.handleUseLocation} disabled={location.locating} className="locate-btn"><Icon name="pin" size={18} />{location.locating ? t('locate_loading') : t('locate_btn')}</button>

            <label htmlFor="pet-district">{t('district_label')}</label>
            <select id="pet-district" name="district" value={form.district} onChange={event => selectDistrict(event.target.value as District, true)} required aria-invalid={Boolean(fieldErrors.district)} aria-describedby={fieldErrors.district ? 'pet-district-error' : undefined}>
              <option value="" disabled>{t('form_district_select')}</option>
              {DISTRICTS.map((district) => <option key={district}>{district}</option>)}
            </select>
            {coords && <div className="district-hint" aria-live="polite">
              <span>{districtGuess
                ? <>{t('form_district_guess')} <strong>{districtGuess}</strong>. {t('form_district_check')}</>
                : t('form_district_unknown')}</span>
              {districtGuess && districtGuess !== form.district && (
                <Button variant="secondary" size="sm" onClick={() => selectDistrict(districtGuess, false)}>
                  {t('form_use_guess')}
                </Button>
              )}
            </div>}
            {fieldErrors.district && <p id="pet-district-error" className="field-error" role="alert"><Icon name="alert" size={16} />{fieldErrors.district}</p>}

            <label htmlFor="pet-place">{status === 'lost' ? t('place_label_lost') : t('place_label_found')}</label>
            <PublicPlaceHint id="pet-place-hint" />
            <input id="pet-place" name="place" value={form.place} onChange={handleChange} placeholder={t('place_placeholder')} required maxLength={300} aria-invalid={Boolean(fieldErrors.place)} aria-describedby={fieldErrors.place ? 'pet-place-hint pet-place-error' : 'pet-place-hint'} />
            {fieldErrors.place && <p id="pet-place-error" className="field-error" role="alert"><Icon name="alert" size={16} />{fieldErrors.place}</p>}

            {!coords && <Button id="map-toggle" variant="ghost" aria-expanded={showMap} aria-controls="report-map" onClick={() => setShowMap(value => !value)}>
              <Icon name="pin" size={16} />{t('map_label')} <span className="optional-label">{t('map_optional')}</span>
            </Button>}
            <div id="report-map" className="map-wrap" hidden={!showMap && !coords}>{(showMap || coords) && <LocationMap lat={location.coords?.lat} lng={location.coords?.lng} districtCenter={districtView ? DISTRICT_COORDS[districtView] : null} editable onPick={location.pickPoint} label={t('map_label')} />}</div>
            {location.coords && <p className="coordinates" aria-live="polite"><Icon name="pin" size={15} />{t('location_coords')}: {location.coords.lat.toFixed(4)}, {location.coords.lng.toFixed(4)}
              <Button variant="ghost" size="sm" onClick={() => location.setCoords(null)}>{t('form_remove_pin')}</Button>
            </p>}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="form-step" disabled={submit.submitting}>
            <legend className="sr-only">{steps[2]}</legend>
            {signedInWithReport && <p className="guest-note" role="status"><Icon name="check" size={18} aria-hidden="true" /><span>{t('report_signed_in_note')}</span></p>}
            <p className="report-summary">{form.type && typeLabels[form.type]} · {form.color}<br />{form.district} · {form.place}</p>
            {status === 'lost' && (
              <>
                <label className="reward-check" htmlFor="pet-has-reward">
                  <input id="pet-has-reward" type="checkbox" checked={form.hasReward} onChange={(event) => setForm((current) => ({ ...current, hasReward: event.target.checked }))} />
                  <Icon name="sparkles" size={19} /><span>{t('reward_label')}</span>
                </label>
                {form.hasReward && <><label htmlFor="pet-reward">{t('reward_amount_label')}</label><input id="pet-reward" name="reward" type="number" inputMode="numeric" min={0} max={100000000} step={1} value={form.reward} onChange={handleChange} placeholder={t('reward_placeholder')} /></>}
              </>
            )}

            <PhonePrivacyField id="pet-phone" phone={form.phone} hidden={Boolean(form.phoneHidden)} onPhoneChange={phone => { setForm(current => ({ ...current, phone })); clearError('phone'); }} onHiddenChange={phoneHidden => { setForm(current => ({ ...current, phoneHidden })); clearError('phone'); }} error={fieldErrors.phone} />
            {coords && (
              <section className="location-review" aria-labelledby="location-review-title">
                <h2 id="location-review-title">{t('form_location_review')}</h2>
                <div className="map-wrap"><LocationMap lat={coords.lat} lng={coords.lng} label={t('map_label')} /></div>
                <p className="coordinates">{coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}</p>
              </section>
            )}
            {submit.similarId && (
              <div className="similar-report" role="alert">
                <p>{t('form_duplicate')}</p>
                <a href={`/pets/${submit.similarId}`} target="_blank" rel="noopener noreferrer">{t('form_previous')} ↗</a>
              </div>
            )}
            {submit.error && online && <p className="submit-error" role="alert"><Icon name="alert" size={17} />{submit.error}</p>}

            {!userId && <p className="guest-note"><Icon name="info" size={18} aria-hidden="true" /><span>{t('report_guest_publish_note')}</span></p>}
            <Button type="submit" disabled={submit.submitting || photo.compressing || !online} variant="primary" fullWidth className="form-submit" aria-busy={submit.submitting || photo.compressing}>
              {!userId ? t('report_guest_publish') : submit.submitting ? submit.statusMsg || t('submitting') : submit.similarId ? t('form_post_new') : submit.error ? t('err_retry') : status === 'lost' ? t('submit_lost') : t('submit_found')}
            </Button>
            <span className="sr-only" role="status">{submit.statusMsg}</span>
          </fieldset>
        )}

        <div className="nav-row">
          {step > 0 && <Button type="button" disabled={submit.submitting} onClick={() => { setFieldErrors({}); changeStep(step - 1); }} variant="ghost"><Icon name="arrowLeft" size={18} />{t('form_back_plain')}</Button>}
          {step < steps.length - 1 && <Button type="button" onClick={goNext} disabled={photo.compressing} variant="primary">{t('form_next_plain')}<Icon name="arrowRight" size={18} /></Button>}
        </div>
        <p className="draft-status" role={draft.error ? 'alert' : 'status'}>
          {t(draft.error || (draft.saving ? 'form_draft_saving' : draft.saved ? 'form_draft_saved' : userId ? 'form_draft_hint' : 'form_draft_hint_guest'))}
        </p>
      </form>

      <aside className="preview-col" aria-label={t('preview_label')}>
        <PetPreviewCard status={status} name={form.name} type={form.type} breed={form.breed} color={form.color} district={form.district} place={form.place} phone={form.phoneHidden ? '' : form.phone} photoPreview={photo.preview} hasReward={form.hasReward} />
      </aside>
      {login !== 'closed' && <LoginModal onClose={() => setLogin('closed')} description={t(login === 'saved' ? 'report_guest_login' : 'report_guest_login_unsaved')} />}

      <style jsx>{`
        .form-layout { display: grid; grid-template-columns: minmax(0, 35rem) minmax(17rem, 20rem); justify-content: center; align-items: start; gap: var(--sp-6); width: 100%; }
        .pet-form { display: flex; flex-direction: column; min-width: 0; padding: 24px; background: var(--card); border: 1px solid var(--line); border-radius: 16px; }
        .draft-status { margin: var(--sp-3) 0 0; text-align: center; color: var(--muted); font-size: var(--text-xs); line-height: 1.5; }
        .draft-status[role="alert"] { color: var(--alert); }
        .form-step { display: flex; flex-direction: column; min-width: 0; margin: 0; padding: 0; border: 0; }
        .location-review { display: grid; gap: var(--sp-2); margin-block: var(--sp-4); }
        .location-review h2 { font-size: var(--text-base); font-weight: 650; }
        .preview-col { position: sticky; top: 6.5rem; width: 100%; min-width: 0; }
        .species { margin: var(--sp-4) 0; }
        .species-label { display: block; margin-bottom: var(--sp-2); color: var(--text-primary); font-size: var(--text-base); font-weight: 650; }
        .species-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-2); }
        .species-option { position: relative; display: grid; justify-items: center; gap: 4px; margin: 0; padding: 10px 4px; border: 1.5px solid var(--field-border); border-radius: var(--r-sm); background: var(--card); font-size: var(--text-base); cursor: pointer; }
        .species-option input { position: absolute; inset: 0; min-height: 0; height: 100%; margin: 0; padding: 0; opacity: 0; cursor: pointer; }
        .species-option:hover { background: var(--surface-3); }
        .species-option:has(input:checked) { color: #fff; background: var(--primary-dark); border-color: var(--primary-dark); }
        .species-option:has(input:focus-visible) { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .pet-form :global(.paw.active), .pet-form :global(.paw.done) {
          background: var(--primary-dark); color: #fff; border-color: var(--primary-dark); box-shadow: none;
        }
        .pet-form :global(.paw.active) { outline: 2px solid var(--primary-dark); outline-offset: 2px; }
        .pet-form :global(.trail-line.filled) { background: var(--primary-dark); }
        .pet-form :global(.trail-label) { font-size: var(--text-xs); }
        label { display: block; margin-top: var(--sp-5); color: var(--text-primary); font-size: var(--text-sm); font-weight: 600; }
        .form-step > label:first-of-type { margin-top: 0; }
        input, select { width: 100%; min-height: var(--touch-target); padding: var(--sp-3) var(--sp-4); color: var(--ink); background: var(--card); border: 1.5px solid var(--line); border-radius: var(--r-sm); font: inherit; transition: border-color var(--dur-fast) var(--ease-out), box-shadow var(--dur-fast) var(--ease-out); }
        input:hover, select:hover { border-color: var(--muted); }
        input:focus-visible, select:focus-visible { outline: none; border-color: var(--border-focus); box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 18%, transparent); }
        input[aria-invalid='true'] { border-color: var(--alert); }
        .upload-zone { width: 100%; font: inherit; display: flex; align-items: center; justify-content: center; min-height: 6rem; padding: var(--sp-3); color: var(--muted); background: var(--overcast); border: 1.5px dashed var(--line); border-radius: var(--r-md); text-align: center; cursor: pointer; transition: border-color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out); }
        .upload-zone.processing { flex-direction: column; cursor: default; gap: var(--sp-2); }
        button.upload-zone:hover { border-color: var(--border-strong); background: var(--surface-3); }
        .upload-zone:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 3px; }
        .upload-message { display: flex; flex-direction: column; align-items: center; gap: var(--sp-2); font-weight: 700; }
        .upload-message small { color: var(--muted); font-size: var(--text-xs); font-weight: 500; }
        .selected-photos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-2); width: 100%; }
        .selected-photo { position: relative; min-height: 7.5rem; overflow: hidden; background: var(--surface-3); border-radius: var(--r-sm); }
        .selected-photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
        .photo-number { position: absolute; left: var(--sp-2); bottom: var(--sp-2); min-width: 1.6rem; padding: var(--sp-1) var(--sp-2); color: var(--text-on-accent); background: color-mix(in srgb, var(--ink) 76%, transparent); border-radius: var(--r-pill); font-size: var(--text-xs); font-weight: 800; }
        .photo-remove { position: absolute; top: var(--sp-2); right: var(--sp-2); display: grid; place-items: center; width: var(--touch-target); height: var(--touch-target); padding: 0; color: var(--text-on-accent); background: color-mix(in srgb, var(--ink) 78%, transparent); border: 0; border-radius: 50%; cursor: pointer; }
        .photo-remove:hover { background: var(--alert); }
        .photo-remove:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .photo-quality { margin: 8px 0 4px; color: var(--text-secondary); font-size: var(--text-xs); }
        .pq-title { padding: 8px 0; min-height: 36px; color: var(--text-primary); font-weight: 600; cursor: pointer; }
        .pq-title:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .photo-quality ul { display: grid; gap: var(--sp-1); margin: 0; padding-left: var(--sp-5); }
        .photo-quality li { margin: 0; line-height: 1.5; }
        .pq-match { margin: var(--sp-2) 0 0; }
        .extra-details { margin-top: var(--sp-3); border-top: 1px solid var(--line); }
        .extra-details label { margin: var(--sp-3) 0 var(--sp-1); }
        .extra-details summary { font-size: var(--text-sm); min-height: var(--touch-target); }
        .report-summary, .similar-report, .connection-warning { padding: var(--sp-3); background: var(--surface-3); border-radius: var(--r-md); color: var(--ink); font-size: var(--text-sm); line-height: 1.5; overflow-wrap: anywhere; }
        .guest-note { display: flex; align-items: flex-start; gap: var(--sp-2); margin: 0 0 var(--sp-4); padding: var(--sp-3); color: var(--text-primary); background: var(--surface-3); border-radius: var(--r-md); font-size: var(--text-sm); line-height: 1.45; }
        .guest-note :global(svg) { flex: 0 0 auto; margin-top: 1px; color: var(--field-label); }
        .form-step > .guest-note:not(:first-of-type) { margin: var(--sp-5) 0 var(--sp-3); }
        .report-summary { margin-block: var(--sp-3) var(--sp-2); }
        .connection-warning, .similar-report { margin: var(--sp-3) 0; border-inline-start: 3px solid var(--alert); }
        .similar-report a { display: inline-flex; align-items: center; min-height: var(--touch-target); text-decoration: underline; font-weight: 600; color: var(--ink); }
        .pet-form :global(#map-toggle) { margin-top: var(--sp-4); white-space: normal; height: auto; }
        .optional-label { color: var(--muted); font-weight: 500; }
        .map-wrap { margin-top: var(--sp-2); overflow: hidden; border-radius: var(--r-md); }
        .district-hint { display:flex; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 12px; margin-top:8px; border-radius:var(--r-sm); background:var(--surface-3); color:var(--text-primary); font-size:var(--text-sm); }
        .district-hint span { flex:1 1 170px; }
        .coordinates { flex-wrap:wrap; }
        .coordinates, .ai-wait { display: flex; align-items: center; gap: var(--sp-1); margin: var(--sp-2) 0 0; color: var(--muted); font-size: var(--text-xs); }
        .field-error, .submit-error { display: flex; align-items: flex-start; gap: var(--sp-2); margin: var(--sp-2) 0 0; color: var(--alert); font-size: var(--text-sm); font-weight: 600; }
        .field-error :global(svg), .submit-error :global(svg) { flex: 0 0 auto; margin-top: 0.1rem; }
        .reward-check { display: flex; align-items: center; gap: var(--sp-2); min-height: var(--touch-target); margin-top: 0; cursor: pointer; }
        .reward-check input { width: 1.25rem; min-height: 1.25rem; margin: 0; accent-color: var(--primary-dark); }
        .locate-btn { display: inline-flex; align-items: center; justify-content: center; align-self: flex-start; gap: var(--sp-2); min-height: var(--touch-target); padding: var(--sp-2) var(--sp-4); color: var(--primary); background: transparent; border: 1px solid var(--border-subtle); border-radius: 10px; font: inherit; font-weight: 600; cursor: pointer; }
        .locate-btn:hover { background: var(--eyebrow-bg); }
        .locate-btn:disabled { opacity: 0.6; cursor: wait; }
        .locate-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .form-submit { margin-top: 20px; }
        .pet-form :global(.btn-base[data-variant="primary"]) { background: var(--primary-dark); border-radius: 10px; box-shadow: none; }
        .nav-row { display: flex; gap: var(--sp-3); margin-top: 20px; }
        .nav-row :global(.btn-base) { flex: 1; }
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
        @media (max-width: 900px) { .form-layout { grid-template-columns: minmax(0, 38rem); gap: 0; } .preview-col { display: none; } }
        @media (max-width: 640px) { .pet-form { padding: var(--sp-5); border-radius: var(--r-lg); } input, select { font-size: 1rem; } .locate-btn { width: 100%; } }
        @media (max-width: 640px) {
          .upload-zone { min-height: 4.5rem; padding: var(--sp-2); }
          .upload-message { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--sp-3); align-items: center; text-align: left; }
          .upload-message :global(svg) { grid-row: 1 / 3; }
          .upload-message small { grid-column: 2; }
          .selected-photos .upload-message { display: flex; gap: 2px; text-align: center; font-size: var(--text-sm); }
          .photo-quality { margin: 0; }
          .pq-title { display: list-item; padding-block: var(--sp-3); min-height: var(--touch-target); }
          .form-step > label { margin-top: var(--sp-3); }
          .nav-row { margin-top: var(--sp-2); }
        }
        @media (max-width: 420px) { .pet-form { padding: var(--sp-4); border-radius: var(--r-md); } .nav-row { gap: var(--sp-2); } .selected-photo { min-height: 6.5rem; } }
        @media (prefers-reduced-motion: reduce) { input, select, .upload-zone { transition: none; } }
      `}</style>
    </div>
  );
}
