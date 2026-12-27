'use client';
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAuth } from '../lib/useAuth';
import { useLanguage } from '../lib/i18n';
import { areaName } from '../lib/areaNames';
import { useToast } from './Toast';
import { CLINIC_AREAS, searchClinics, findNearestClinics, isMappedClinic } from '../lib/clinicService';
import { clinicOpening } from '../lib/clinicHours';
import ClinicMap from './ClinicMap';
import ClinicCard from './ClinicCard';
import AppointmentModal from './AppointmentModal';
import AppointmentsSection from './AppointmentsSection';
import LoginModal from './LoginModal';
import EmptyState from './ui/EmptyState';
import Button from './ui/Button';
import Icon from './ui/icons';
import Modal from './ui/Modal';
import type { CheckedVetClinic, VetClinic, VetService } from '../lib/types';
import type { TranslationKey } from '../lib/i18n';

const SERVICE_OPTIONS: VetService[] = ['Үзлэг', 'Вакцин', 'Мэс засал', 'Шүд арчилгаа', 'Рентген', 'ЭХО', 'Цусны шинжилгээ', 'Микрочип', 'Туулгалт', 'Арчилгаа'];
const PAGE_SIZE = 8;
const SINGLE_COLUMN_CLINICS = '(max-width: 1100px)';
const DEFAULT_FILTERS = { district: '', service: '' as VetService | '', query: '', openNow: false };
const SERVICE_I18N: Record<VetService, TranslationKey> = {
  'Үзлэг': 'service_exam', 'Вакцин': 'service_vaccination', 'Мэс засал': 'service_surgery', 'Шүд арчилгаа': 'service_dental',
  'Рентген': 'service_xray', 'ЭХО': 'service_ultrasound', 'Цусны шинжилгээ': 'service_blood_test',
  'Микрочип': 'service_microchip', 'Туулгалт': 'service_deworming', 'Арчилгаа': 'service_grooming',
};

function subscribeToClinicViewport(onChange: () => void) {
  const viewport = window.matchMedia(SINGLE_COLUMN_CLINICS);
  viewport.addEventListener('change', onChange);
  return () => viewport.removeEventListener('change', onChange);
}

function subscribeToMinute(onChange: () => void) {
  const timer = window.setInterval(onChange, 15_000);
  return () => window.clearInterval(timer);
}

export default function VetClinicList({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth(); const { t, lang } = useLanguage(); const showToast = useToast();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const searchInput = useRef<HTMLInputElement>(null);
  const { district, service, query, openNow } = filters;
  // Unknown on the server, so opening times appear only once the page runs in the browser.
  const now = useSyncExternalStore<number | null>(subscribeToMinute, () => Math.floor(Date.now() / 60_000), () => null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const compact = useSyncExternalStore(subscribeToClinicViewport, () => window.matchMedia(SINGLE_COLUMN_CLINICS).matches, () => false);
  const [showMap, setShowMap] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const chosenFilters = Number(Boolean(district)) + Number(Boolean(service));
  const closeMap = useCallback(() => setShowMap(false), []);
  const [userCoords, setUserCoords] = useState<[number, number] | null>(null); const [locating, setLocating] = useState(false); const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bookingClinic, setBookingClinic] = useState<CheckedVetClinic | null>(null); const [showLogin, setShowLogin] = useState(false); const [apptRefreshKey, setApptRefreshKey] = useState(0);
  const hasFilters = Boolean(district || service || query || openNow || userCoords);
  const filtered = useMemo<(VetClinic & { distanceKm?: number })[]>(() => {
    const found = searchClinics(filters);
    const result = openNow && now !== null ? found.filter((clinic) => clinicOpening(clinic.hoursEn, now)?.state === 'open') : found;
    if (!userCoords) return result;
    const mapped = result.filter(isMappedClinic);
    return [...findNearestClinics(...userCoords, mapped, mapped.length), ...result.filter((clinic) => !isMappedClinic(clinic))];
  }, [filters, openNow, now, userCoords]);
  const mappedClinics = useMemo(() => filtered.filter(isMappedClinic), [filtered]);
  const mapContent = mappedClinics.length > 0 ? (
    <ClinicMap clinics={mappedClinics} selectedId={selectedId} userCoords={userCoords} onSelect={setSelectedId} label={t('clinics_map_label')} userLocationLabel={t('clinics_user_location')} inDialog={compact} />
  ) : <p>{t('clinics_map_no_locations')}</p>;

  function updateFilters(changes: Partial<typeof DEFAULT_FILTERS>) {
    setFilters((current) => ({ ...current, ...changes }));
    setVisibleCount(PAGE_SIZE);
    setSelectedId(null);
  }

  function handleLocation() {
    if (!navigator.geolocation) { showToast(t('clinics_nearby_none'), 'error'); return; }
    setLocating(true); navigator.geolocation.getCurrentPosition((position) => { setUserCoords([position.coords.latitude, position.coords.longitude]); setVisibleCount(PAGE_SIZE); setSelectedId(null); setLocating(false); }, () => { setLocating(false); showToast(t('clinics_nearby_none'), 'error'); }, { timeout: 10000, maximumAge: 60000 });
  }
  function resetFilters() {
    updateFilters(DEFAULT_FILTERS);
    setUserCoords(null);
    searchInput.current?.focus();
  }
  function handleBook(clinic: CheckedVetClinic) { if (!user) { setShowLogin(true); return; } setBookingClinic(clinic); }
  function handleClinicMap(clinicId: string) {
    setSelectedId((current) => !compact && current === clinicId ? null : clinicId);
    if (compact) setShowMap(true);
  }

  return (
    <div className={embedded ? 'clinic-embedded' : 'clinic-directory page-shell'}>
      {!embedded && <header className="page-header"><h1>{t('clinics_title')}</h1><p>{t('clinics_desc')}</p></header>}
      <aside className="data-notice" aria-labelledby="clinic-notice-title"><span><Icon name="info" size={20} /></span><div><h2 id="clinic-notice-title">{t('clinics_data_notice_title')}</h2><p id="clinic-call-first"><span className="notice-full">{t('clinics_data_notice_desc')}</span><span className="notice-short" aria-hidden="true">{t('clinics_data_notice_short')}</span></p></div></aside>

      <section className="filters-panel" aria-labelledby="clinic-filters-title">
        <div className="filters-heading">
          <h2 id="clinic-filters-title">{t('clinics_filters_title')}</h2>
        </div>
        <div className={`filter-grid${showFilters ? ' open' : ''}`}>
          <label htmlFor="clinic-search"><span>{t('clinics_search_label')}</span><span className="input-wrap"><Icon name="search" size={18} /><input ref={searchInput} id="clinic-search" type="search" value={query} onChange={(event) => updateFilters({ query: event.target.value })} placeholder={lang === 'mn' ? 'Нэр, хаяг, утас' : 'Name or address'} /></span></label>
          <button type="button" className="filter-toggle" aria-expanded={showFilters} aria-controls="clinic-district clinic-service" onClick={() => setShowFilters(!showFilters)}>
            {t('listings_filters_toggle')}{chosenFilters > 0 && ` (${chosenFilters})`}
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <label htmlFor="clinic-district"><span>{t('clinics_district_label')}</span><select id="clinic-district" value={district} onChange={(event) => updateFilters({ district: event.target.value })}><option value="">{t('clinics_all_areas')}</option>{CLINIC_AREAS.map((value) => <option key={value} value={value}>{areaName(value, lang)}</option>)}</select></label>
          <label htmlFor="clinic-service"><span>{t('clinics_service_label')}</span><select id="clinic-service" value={service} onChange={(event) => updateFilters({ service: event.target.value as VetService | '' })}><option value="">{t('clinics_service_filter')}</option>{SERVICE_OPTIONS.map((value) => <option key={value} value={value}>{t(SERVICE_I18N[value])}</option>)}</select></label>
          <div className="filter-actions">
            <Button variant={openNow ? 'primary' : 'ghost'} aria-pressed={openNow} onClick={() => updateFilters({ openNow: !openNow })}>{t('clinics_open_now')}</Button>
            <Button variant="ghost" onClick={handleLocation} disabled={locating} aria-busy={locating}>{locating ? t('clinics_locating') : t('clinics_use_location')}</Button>
            {compact && <Button variant="ghost" aria-haspopup="dialog" onClick={() => setShowMap(true)}>{t('clinics_view_map')}</Button>}
          </div>
        </div>
        {hasFilters && <button type="button" className="reset-filters" onClick={resetFilters}>{t('clinics_clear_filters')}</button>}
      </section>

      <div className="clinic-explorer">
        <section className="clinic-results" aria-labelledby="clinic-results-title">
          <div className="results-heading"><h2 id="clinic-results-title">{t('clinics_results_title')}</h2><p aria-live="polite">{filtered.length} {t(filtered.length === 1 ? 'clinics_results_count_one' : 'clinics_results_count')}</p></div>
          {filtered.length === 0 ? (
            <EmptyState icon={<Icon name="cross" size={30} />} title={t('empty_no_results_title')} description={t(openNow ? 'clinics_open_empty_desc' : 'clinics_empty_desc')}><Button variant="secondary" onClick={resetFilters}>{t('clinics_clear_filters')}</Button></EmptyState>
          ) : (
            <div className="clinic-list">
              {filtered.slice(0, visibleCount).map((clinic) => (
                <ClinicCard
                  key={clinic.id}
                  clinic={clinic}
                  now={now}
                  distanceKm={clinic.distanceKm}
                  selected={selectedId === clinic.id}
                  onSelect={isMappedClinic(clinic) ? () => handleClinicMap(clinic.id) : undefined}
                  onBook={!clinic.source ? () => handleBook(clinic) : undefined}
                />
              ))}
              {visibleCount < filtered.length && (
                <Button variant="secondary" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}>{t('load_more')}</Button>
              )}
            </div>
          )}
        </section>
        {!compact && (
          <section className="map-panel sticky-sidebar" aria-labelledby="clinic-map-title">
            <div className="map-heading"><span className="map-icon"><Icon name="pin" size={18} /></span><h2 id="clinic-map-title">{t('clinics_map_title')}</h2></div>
            {mapContent}
          </section>
        )}
      </div>
      {compact && showMap && (
        <Modal open onClose={closeMap} title={t('clinics_map_title')} closeLabel={t('close')}>
          {mapContent}
        </Modal>
      )}

      {user && <AppointmentsSection refreshKey={apptRefreshKey} onChange={() => setApptRefreshKey((key) => key + 1)} />}
      {bookingClinic && <AppointmentModal clinic={bookingClinic} onClose={() => setBookingClinic(null)} onCreated={() => setApptRefreshKey((key) => key + 1)} />}
      {showLogin && <LoginModal description={`${t('clinics_book_confirmation')} ${t('clinics_book_login')}`} onClose={() => setShowLogin(false)} />}

      <style jsx>{`
        .clinic-directory .page-header { margin-bottom: var(--sp-3); padding-bottom: var(--sp-3); }
        .clinic-directory .page-header p { max-width: none; }
        .reset-filters { display: block; margin-inline-start: auto; }
        .data-notice{display:flex;align-items:center;gap:var(--sp-2);margin-bottom:var(--sp-3);padding:var(--sp-2) var(--sp-3);color:var(--primary);background:color-mix(in srgb,var(--clinic) 10%,var(--card));border:1px solid color-mix(in srgb,var(--clinic) 28%,var(--line));border-radius:var(--r-lg)}.data-notice>span{display:flex;padding:var(--sp-1);color:var(--clinic);background:var(--card);border-radius:var(--r-sm)}.data-notice h2,.filters-heading{position:absolute;width:1px;height:1px;margin:0;padding:0;overflow:hidden;clip-path:inset(50%)}.notice-short,.filter-toggle{display:none}.data-notice p{margin:0;color:var(--muted);font-size:var(--text-base);line-height:1.6}
        .filters-panel{margin-bottom:var(--sp-4);padding:var(--sp-3);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);}.results-heading{display:flex;justify-content:space-between;gap:var(--sp-4);margin-bottom:var(--sp-3)}h2{margin:0;color:var(--ink);font-family:var(--font-heading);font-size:var(--text-xl)}.reset-filters{min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--field-label);background:transparent;border:0;border-radius: var(--r-md);font:inherit;font-size:var(--text-base);font-weight:700;cursor:pointer}.reset-filters:hover{background:var(--eyebrow-bg)}.reset-filters:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}
        .filter-grid{display:grid;grid-template-columns:minmax(15rem,1.5fr) repeat(2,minmax(10rem,1fr)) auto;gap:var(--sp-3);align-items:end}.filter-actions{display:flex;gap:var(--sp-2)}label{display:flex;flex-direction:column;gap:var(--sp-2);min-width:0;color:var(--text-secondary);font-size:var(--text-xs);font-weight:600}input,select{width:100%;min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--ink);background:var(--surface-2);border:1px solid var(--field-border);border-radius:var(--r-sm);font:inherit;font-size:var(--text-base);font-weight:400}input:focus-visible,select:focus-visible{outline:2px solid var(--border-focus);outline-offset:1px}.input-wrap{position:relative;display:flex;align-items:center}.input-wrap :global(svg){position:absolute;left:var(--sp-3);color:var(--muted);pointer-events:none}.input-wrap input{padding-left:40px}.filter-actions :global(.btn-base[data-variant='ghost']){color:var(--field-label)}.filter-actions :global(.btn-base){min-height:var(--touch-target);padding-inline:var(--sp-3);justify-content:center;white-space:nowrap}
        .clinic-explorer{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(22rem,.92fr);gap:var(--sp-5);align-items:start}.results-heading{align-items:center}.results-heading p{margin:0;color:var(--muted);font-size:var(--text-base)}.clinic-list{display:grid;gap:var(--sp-4)}.map-panel{display:flex;flex-direction:column;max-height:calc(100dvh - var(--sticky-sidebar-top) - var(--sp-4));padding:var(--sp-4);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);}.map-panel :global(.clinic-map){min-height:0;flex-shrink:1}.map-heading{display:flex;flex-shrink:0;align-items:center;gap:var(--sp-2);margin-bottom:var(--sp-3)}.map-heading h2{font-size:var(--text-lg)}.map-icon{display:flex;padding:var(--sp-2);color:var(--clinic);background:color-mix(in srgb,var(--clinic) 12%,var(--card));border-radius:var(--r-sm)}
        @media(max-width:1100px){.filter-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.filter-grid label[for="clinic-search"],.filter-actions{grid-column:1/-1}.filter-actions :global(.btn-base){flex:1 1 0;min-width:0}.clinic-explorer{grid-template-columns:1fr}.map-panel{display:none}}
        @media (max-width: 640px), (max-width: 1100px) and (orientation: landscape) and (max-height: 480px) {
          .clinic-directory .page-header { margin-bottom: var(--sp-2); padding-bottom: var(--sp-2); }
          .map-panel { display: none; }
          /* The placeholder and the first option already say what each field is for. */
          .filter-grid label > span:first-child { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
          .data-notice { padding: var(--sp-2); }
          .filters-panel { margin-bottom: var(--sp-3); padding: var(--sp-2); }
          .results-heading { align-items: center; gap: var(--sp-2); margin-bottom: var(--sp-2); }
          .results-heading h2 { font-size: var(--text-base); }
          .filter-grid { gap: var(--sp-2); }
          select { padding-inline: var(--sp-2); text-overflow: ellipsis; }
          .filter-actions :global(.btn-base) { flex: 1 1 auto; padding-inline: var(--sp-1); white-space: normal; text-align: center; line-height: 1.25; }
        }
        @media (max-width: 350px) and (orientation: portrait) {
          .input-wrap :global(svg) { display: none; }
          .input-wrap input { padding-left: var(--sp-3); }
        }
        /* On an upright phone the first clinic comes before the finer choices. */
        @media (max-width: 640px) and (orientation: portrait) {
          .clinic-directory .page-header p { display: none; }
          .clinic-directory .page-header h1 { margin-bottom: 0; }
          .notice-full { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
          .notice-short { display: inline; }
          .data-notice { margin-bottom: var(--sp-2); padding-block: var(--sp-1); }
          .filter-grid { display: flex; flex-wrap: wrap; }
          /* Leaves the first line to the search and its button, never to a third field. */
          .filter-grid label[for="clinic-search"] { flex: 1 1 calc(100% - 9.5rem); }
          .filter-toggle {
            display: inline-flex; flex: 0 0 auto; align-items: center; gap: var(--sp-1); min-height: var(--touch-target);
            padding: var(--sp-2) var(--sp-3); color: var(--text-primary); background: var(--card); white-space: nowrap; cursor: pointer;
            border: 1px solid var(--field-border); border-radius: var(--r-sm); font: inherit; font-size: var(--text-xs); font-weight: 600;
          }
          .filter-toggle:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
          .filter-toggle[aria-expanded='true'] svg { transform: rotate(180deg); }
          /* Side by side only where the longest choice still fits; otherwise one per line. */
          .filter-grid label:not([for="clinic-search"]) { flex: 1 1 9.5rem; }
          .filter-grid:not(.open) label:not([for="clinic-search"]) { display: none; }
          .filter-actions { flex: 1 0 100%; }
        }
        @media (max-width: 360px) {
          .filter-actions { gap: var(--sp-1); }
          .filter-actions :global(.btn-base) { white-space: nowrap; font-size: var(--text-xs); }
        }
        @media (max-width: 1100px) and (orientation: landscape) and (max-height: 480px) {
          .clinic-directory .page-header h1 { margin-bottom: 0; font-size: var(--text-xl); }
          .clinic-directory .page-header p { display: none; }
          .data-notice { margin-bottom: var(--sp-2); padding: var(--sp-1) var(--sp-2); }
          .filter-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          .filter-grid label[for="clinic-search"] { grid-column: auto; }
        }
        @media (max-width: 640px) and (orientation: landscape) and (max-height: 400px) {
          .clinic-directory, .clinic-embedded { display: flex; flex-direction: column; }
          .clinic-directory .page-header, .filters-panel { order: -1; }
          .clinic-directory .page-header { padding-bottom: 0; border: 0; margin-bottom: var(--sp-1); }
          .filters-panel { padding: var(--sp-1) var(--sp-2); }
        }
      `}</style>
    </div>
  );
}
