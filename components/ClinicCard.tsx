'use client';
import { useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { areaName } from '../lib/areaNames';
import Button from './ui/Button';
import Icon from './ui/icons';
import { clinicMapSearchUrl, distanceLabel } from '../lib/clinicService';
import { clinicOpening, parseClinicHours } from '../lib/clinicHours';
import type { VetClinic, VetService } from '../lib/types';
import type { TranslationKey } from '../lib/i18n';

const SERVICE_I18N: Record<VetService, TranslationKey> = {
  'Үзлэг': 'service_exam', 'Вакцин': 'service_vaccination', 'Мэс засал': 'service_surgery', 'Шүд арчилгаа': 'service_dental',
  'Рентген': 'service_xray', 'ЭХО': 'service_ultrasound', 'Цусны шинжилгээ': 'service_blood_test',
  'Микрочип': 'service_microchip', 'Туулгалт': 'service_deworming', 'Арчилгаа': 'service_grooming',
};

export default function ClinicCard({ clinic, now, distanceKm, selected, onSelect, onBook }: { clinic: VetClinic; now?: number | null; distanceKm?: number; selected?: boolean; onSelect?: () => void; onBook?: () => void; }) {
  const { t, lang } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const opening = now == null ? null : clinicOpening(clinic.hoursEn, now);
  const openingText = opening && (opening.state === 'open'
    ? t('clinics_open_until').replace('{time}', opening.closes)
    : t(opening.inDays === 0 ? 'clinics_opens_today' : opening.inDays === 1 ? 'clinics_opens_tomorrow' : 'clinics_opens_day')
      .replace('{day}', t('clinics_weekdays').split(',')[opening.day]).replace('{time}', opening.opens));
  // Without a schedule there is no open or closed, so the wording itself takes that line.
  const writtenHours = lang === 'en' ? clinic.hoursEn || 'Call for opening hours' : clinic.hours;
  const scheduled = Boolean(parseClinicHours(clinic.hoursEn));
  const mapLabel = t(clinic.location ? 'clinics_open_maps' : 'clinics_search_maps');
  return (
    <article className={`clinic-card${selected ? ' selected' : ''}${expanded ? ' expanded' : ''}`} aria-label={clinic.name}>
      <div className="clinic-heading"><span className="clinic-icon" aria-hidden="true"><Icon name="cross" size={22} /></span><div><h3>{clinic.name}</h3><p className="district"><Icon name="pin" size={14} aria-hidden="true" />{areaName(clinic.district, lang)}</p>{opening && <p className={`opening ${opening.state}`}>{openingText}</p>}{!scheduled && <p className="opening unknown"><Icon name="info" size={14} aria-hidden="true" />{writtenHours}</p>}</div>{distanceKm != null && <span className="distance">{distanceLabel(distanceKm, lang)}</span>}</div>
      <dl className="clinic-facts">
        <div className="phone-extra"><dt>{t('clinics_address').replace(':', '')}</dt><dd>{clinic.address}</dd></div>
        {scheduled && <div className="phone-extra"><dt>{t('clinics_hours').replace(':', '')}</dt><dd>{writtenHours}</dd></div>}
        <div className="phone-fact"><dt>{t('clinics_phone').replace(':', '')}</dt><dd className="phone-list">{(clinic.phones || [clinic.phone]).map((phone) => <a key={phone} href={`tel:${phone}`}><Icon name="phone" size={14} />{phone}</a>)}</dd></div>
      </dl>
      <div className="clinic-actions">
        {onSelect ? <Button variant={selected ? 'secondary' : 'ghost'} onClick={onSelect} aria-pressed={selected} aria-label={selected ? undefined : `${t('clinics_show_map')}: ${clinic.name}`}><Icon name="pin" size={15} />{selected ? t('clinics_selected') : t('clinics_show_map')}</Button> : <a href={clinic.location?.mapUrl ?? clinicMapSearchUrl(clinic)} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={15} />{mapLabel}</a>}
        {onBook && <Button variant="ghost" onClick={onBook} aria-describedby="clinic-call-first"><Icon name="calendar" size={15} />{t('clinics_book')}</Button>}
        <button type="button" className="clinic-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {t(expanded ? 'clinics_less' : 'clinics_more')}
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
      {clinic.note && <p className="clinic-note extra"><Icon name="info" size={15} aria-hidden="true" />{lang === 'en' ? (clinic.noteEn || 'Please call the clinic for service details.') : clinic.note}</p>}
      {clinic.services.length > 0 && <ul className="services extra" aria-label={t('clinics_services').replace(':', '')}>{clinic.services.map((service) => <li key={service}>{t(SERVICE_I18N[service])}</li>)}</ul>}
      <details className="clinic-source extra">
        <summary>{t('clinics_source_details')}</summary>
        <ul>
          {clinic.services.length > 0 && <li className={clinic.serviceDetailsVerified ? 'verified' : undefined}><Icon name={clinic.serviceDetailsVerified ? 'check' : 'info'} size={14} />{t(clinic.serviceDetailsVerified ? 'clinics_services_verified' : 'clinics_services_unverified')}</li>}
          {clinic.source ? (
            <li>
              <Icon name="info" size={14} />
              <a href={clinic.source.url} target="_blank" rel="noopener noreferrer">{clinic.source.publisher}</a>
              <time dateTime={clinic.source.publishedAt}>{clinic.source.publishedAt}</time>
            </li>
          ) : (
            <li><Icon name="check" size={14} />{t('clinics_verified')}: {clinic.verifiedAt}</li>
          )}
          {onSelect && <li><a href={clinic.location?.mapUrl ?? clinicMapSearchUrl(clinic)} target="_blank" rel="noopener noreferrer"><Icon name="pin" size={14} />{mapLabel}</a></li>}
          {clinic.websiteUrl && <li><a href={clinic.websiteUrl} target="_blank" rel="noopener noreferrer"><Icon name="externalLink" size={14} />{t('clinics_open_page')}</a></li>}
        </ul>
      </details>
      <style jsx>{`
        .clinic-card { display: flex; flex-direction: column; gap: var(--sp-3); padding: var(--sp-4); background: var(--card); border: 1px solid var(--line); border-radius: var(--r-lg); transition: border-color var(--dur-fast); }
        @media (hover: hover) and (pointer: fine) { .clinic-card:hover { border-color: var(--primary-light); } }
        .clinic-card.selected { border-color: var(--border-focus); }
        .clinic-heading { display: flex; align-items: flex-start; gap: var(--sp-3); }
        .clinic-heading > div { flex: 1; min-width: 0; }
        .clinic-icon { display: flex; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; flex: 0 0 auto; color: var(--clinic); background: color-mix(in srgb, var(--clinic) 14%, var(--card)); border-radius: var(--r-md); }
        h3 { margin: 0; color: var(--ink); font-family: var(--font-display); font-size: var(--text-lg); line-height: var(--lh-tight); }
        .district { display: flex; align-items: center; gap: var(--sp-1); margin: var(--sp-1) 0 0; color: var(--text-secondary); font-size: var(--text-xs); }
        .opening { display: flex; align-items: center; gap: var(--sp-2); margin: var(--sp-1) 0 0; color: var(--text-secondary); font-size: var(--text-xs); line-height: 1.4; }
        .opening::before { width: 8px; height: 8px; flex: 0 0 auto; border: 2px solid currentColor; border-radius: 50%; content: ''; }
        .opening.open { color: var(--success-text); font-weight: 700; }
        .opening.open::before { background: currentColor; }
        .opening.unknown::before { content: none; }
        .distance { padding: var(--sp-1) var(--sp-2); color: var(--field-label); background: color-mix(in srgb, var(--field-label) 12%, var(--card)); border-radius: var(--r-pill); font-size: var(--text-xs); font-weight: 700; white-space: nowrap; }
        .clinic-facts { display: grid; gap: var(--sp-2); margin: 0; }
        .clinic-facts > div { display: grid; grid-template-columns: 6rem minmax(0, 1fr); gap: var(--sp-2); font-size: var(--text-base); line-height: 1.5; }
        dt { color: var(--text-secondary); }
        dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }
        .phone-fact { align-items: center; }
        .phone-list { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
        a { color: var(--field-label); font-weight: 600; text-decoration: none; }
        a:hover { color: var(--ink); }
        .phone-list a { display: inline-flex; align-items: center; gap: var(--sp-2); min-height: var(--touch-target); padding: var(--sp-1) var(--sp-3); border-radius: var(--r-sm); }
        /* The clinic confirms every visit by phone, so its first number is the only filled button of the card. */
        .phone-list a:first-child { background: var(--btn-soft); }
        @media (hover: hover) and (pointer: fine) { .phone-list a:hover { background: var(--btn-soft); } .phone-list a:first-child:hover { background: var(--btn-soft-hover); } }
        .clinic-note { display: flex; align-items: flex-start; gap: var(--sp-2); margin: 0; padding: var(--sp-2) var(--sp-3); color: var(--text-primary); background: var(--surface-3); border-radius: var(--r-sm); font-size: var(--text-xs); line-height: 1.5; }
        .clinic-note :global(svg) { flex: 0 0 auto; margin-top: 2px; }
        ul { margin: 0; padding: 0; list-style: none; }
        .services { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
        .services li { padding: var(--sp-1) var(--sp-3); color: var(--field-label); background: color-mix(in srgb, var(--field-label) 12%, var(--card)); border-radius: var(--r-pill); font-size: var(--text-xs); font-weight: 600; }
        .clinic-actions { display: flex; flex-wrap: wrap; gap: var(--sp-2); }
        /* Words without a fill start where the text above them starts. */
        .clinic-actions > :global(.btn-base[data-variant='ghost']) { padding-inline: var(--sp-2); }
        .clinic-actions > :global(.btn-base[data-variant='ghost']:first-child) { margin-inline-start: calc(var(--sp-2) * -1); }
        .clinic-actions > a { display: inline-flex; align-items: center; gap: var(--sp-2); min-height: var(--touch-target); font-size: var(--text-base); }
        .clinic-source { border-top: 1px solid var(--line); font-size: var(--text-xs); }
        .clinic-source summary { padding-top: var(--sp-3); color: var(--text-secondary); font-weight: 600; cursor: pointer; }
        .clinic-source ul { padding-top: var(--sp-2); }
        .clinic-source li, .clinic-source li > a { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
        .clinic-source li { min-height: 32px; color: var(--text-secondary); }
        .clinic-source .verified { color: var(--success-text); }
        /* The note, services and sources wait behind one button that stays where it is. */
        .clinic-card:not(.expanded) .extra { display: none; }
        .clinic-more {
          display: flex; align-items: center; justify-content: center; gap: var(--sp-1); min-height: var(--touch-target);
          margin-inline-start: auto; padding: 0 var(--sp-2); cursor: pointer;
          color: var(--field-label); background: none; border: 0; font: inherit; font-size: var(--text-base); font-weight: 600;
        }
        .clinic-more:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; border-radius: var(--r-sm); }
        .clinic-more[aria-expanded='true'] svg { transform: rotate(180deg); }
        @media (max-width: 700px) {
          .clinic-card { flex-flow: row wrap; align-items: flex-start; gap: var(--sp-3) var(--sp-2); padding: var(--sp-3); border-radius: var(--r-md); }
          /* Name, open now, one number and one button to the rest: two clinics or more fit on a screen. */
          .clinic-heading, .phone-extra, .extra { flex: 1 0 100%; min-width: 0; }
          .clinic-facts, .clinic-actions { display: contents; }
          /* Half a row each, so nothing else joins this row when the card opens. */
          .phone-fact, .clinic-more { flex: 1 0 calc(50% - var(--sp-1)); min-width: 0; }
          .phone-fact dt { display: none; }
          .clinic-facts > .phone-fact { display: block; }
          .phone-list a { flex: 1 1 100%; justify-content: center; }
          .clinic-card:not(.expanded) .phone-extra,
          .clinic-card:not(.expanded) .phone-list a:not(:first-child),
          .clinic-card:not(.expanded) .clinic-actions > :global(*:not(.clinic-more)) { display: none; }
          .clinic-more { margin: 0; padding: 0 var(--sp-1); }
          .clinic-actions > :global(.btn-base[data-variant='ghost']:first-child) { margin-inline-start: 0; }
          .clinic-actions > :global(*:not(.clinic-more)) { order: 1; }
          .phone-extra { order: 2; }
          .extra { order: 3; }
          .clinic-facts > .phone-extra { grid-template-columns: 4.75rem minmax(0, 1fr); }
          .clinic-actions :global(.btn-base) { flex: 1 1 8rem; padding-inline: var(--sp-2); }
          .clinic-source summary { min-height: var(--touch-target); }
          .clinic-source li > a { min-height: var(--touch-target); }
        }
      `}</style>
    </article>
  );
}
