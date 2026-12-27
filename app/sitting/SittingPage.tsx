'use client';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n';
import { areaName } from '../../lib/areaNames';
import { fetchSittingListings } from '../../lib/sittingService';
import SittingCard from '../../components/SittingCard';
import SkeletonCard from '../../components/SkeletonCard';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import EmptyLinks from '../../components/ui/EmptyLinks';
import RecentListings from '../../components/RecentListings';
import HowItWorks from '../../components/ui/HowItWorks';
import Icon from '../../components/ui/icons';
import { DISTRICTS } from '../../lib/districts';
import { getErrorMessage } from '../../lib/utils';
import type { SittingListing, SittingPetType } from '../../lib/types';
import type { District } from '../../lib/districts';

const TYPE_VALUES: SittingPetType[] = ['Нохой', 'Муур', 'Бусад', 'Бүгд'];

export default function SittingPage({ startsEmpty = false }: { startsEmpty?: boolean }) {
  const { t, lang } = useLanguage();
  const [petType, setPetType] = useState<SittingPetType | ''>('');
  const [district, setDistrict] = useState<District | ''>('');
  const [search, setSearch] = useState('');
  const [listings, setListings] = useState<SittingListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadedFilters, setLoadedFilters] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const filtersKey = JSON.stringify([petType, district, search]);
  const pending = loading || loadedFilters !== filtersKey;
  const hasFilters = Boolean(search || petType || district);
  // Once used, the filters stay: clearing them must not remove the field that receives focus.
  const [filtersUsed, setFiltersUsed] = useState(hasFilters);
  if (hasFilters && !filtersUsed) setFiltersUsed(true);
  // Nothing to filter yet, so the panel would only push the message below the fold.
  const nothingPosted = !loadError && !filtersUsed && (pending ? startsEmpty : listings.length === 0);
  const emptyTitle = t(hasFilters ? 'empty_no_results_title' : 'sitting_empty_title');
  const resultStatus = pending ? t('sitting_loading_label')
    : loadError ? t('sitting_load_error_title')
    : listings.length ? `${listings.length} ${t(listings.length === 1 ? 'results_count_one' : 'results_count')}` : emptyTitle;

  useEffect(() => {
    const timer = setTimeout(() => void load(0), 400);
    return () => { clearTimeout(timer); requestVersion.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  async function load(pageToLoad = 0) {
    const version = ++requestVersion.current;
    if (pageToLoad === 0) setLoading(true); else setLoadingMore(true);
    setLoadError('');
    try {
      const result = await fetchSittingListings({ petType: petType || undefined, district: district || undefined, search: search.trim() || undefined, page: pageToLoad });
      if (version !== requestVersion.current) return;
      setListings((current) => pageToLoad === 0 ? result.listings : [...current, ...result.listings]);
      setHasMore(result.hasMore); setPage(pageToLoad);
    } catch (error) {
      if (version === requestVersion.current) setLoadError(getErrorMessage(error));
    } finally {
      if (version === requestVersion.current) {
        setLoadedFilters(filtersKey);
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  function resetFilters() {
    setSearch(''); setPetType(''); setDistrict('');
    searchInput.current?.focus();
  }
  function typeLabel(value: SittingPetType) {
    return value === 'Нохой' ? t('type_dog') : value === 'Муур' ? t('type_cat') : value === 'Бусад' ? t('type_other') : t('sitting_pet_type_all');
  }

  return (
    <div className="page-shell">
      <header className="page-header page-header--split">
        <div>
        <h1>{t('sitting_title')}</h1><p>{t('sitting_desc')}</p>
        </div>
        <Button as="link" href="/sitting/new" variant="primary"><Icon name="plus" size={18} />{t('sitting_new_btn_plain')}</Button>
      </header>

      {!nothingPosted && <section className="filters-panel" aria-labelledby="sitting-filters-title">
        <div className="filters-heading">
          <div><h2 id="sitting-filters-title">{t('sitting_filters_title')}</h2><p className="result-count" role="status">{resultStatus}</p></div>
          {hasFilters && <button type="button" className="reset-filters" onClick={resetFilters}>{t('sitting_clear_filters')}</button>}
        </div>
        <div className="filter-grid">
          <label htmlFor="sitting-search"><span>{t('sitting_search_label')}</span><span className="input-wrap"><Icon name="search" size={18} /><input ref={searchInput} id="sitting-search" type="search" placeholder={t('sitting_search_placeholder')} value={search} onChange={(event) => setSearch(event.target.value)} /></span></label>
          <label htmlFor="sitting-district"><span>{t('listings_district_label')}</span><select id="sitting-district" value={district} onChange={(event) => setDistrict(event.target.value as District | '')}><option value="">{t('filter_all_districts')}</option>{DISTRICTS.map((value) => <option key={value} value={value}>{areaName(value, lang)}</option>)}</select></label>
          <details className="more-filters">
            <summary>{t('filter_more')}{petType && ' (1)'}</summary>
            <label htmlFor="sitting-type"><span>{t('listings_type_label')}</span><select id="sitting-type" value={petType} onChange={(event) => setPetType(event.target.value as SittingPetType | '')}><option value="">{t('filter_all_types')}</option>{TYPE_VALUES.map((value) => <option key={value} value={value}>{typeLabel(value)}</option>)}</select></label>
          </details>
        </div>
      </section>}

      {pending && !nothingPosted ? <section><div className="results-heading"><h2>{t('sitting_results_title')}</h2></div><div className="sitting-grid" aria-busy="true" aria-label={t('sitting_loading_label')}>{Array.from({ length: 6 }, (_, index) => <SkeletonCard key={index} />)}</div></section>
        : loadError ? <div className="state-panel state-panel--error" role="alert"><span className="state-panel__icon"><Icon name="alert" size={28} /></span><h2>{t('sitting_load_error_title')}</h2><p>{loadError}</p><Button variant="secondary" onClick={() => void load(0)}>{t('err_retry')}</Button></div>
        : nothingPosted || listings.length === 0 ? <><EmptyState icon={<Icon name="home" size={30} />} title={nothingPosted ? emptyTitle : undefined} description={hasFilters ? t('empty_no_results_desc') : t('sitting_empty_desc')}>{hasFilters ? <Button variant="ghost" onClick={resetFilters}>{t('sitting_clear_filters')}</Button> : <EmptyLinks />}</EmptyState>
        {nothingPosted && <><HowItWorks title={t('sitting_how_title')} steps={[
          { title: t('sitting_how_1'), text: t('sitting_how_1_text') },
          { title: t('sitting_how_2'), text: t('sitting_how_2_text') },
          { title: t('sitting_how_3'), text: t('sitting_how_3_text') },
        ]} /><RecentListings /></>}</>
        : <section aria-labelledby="sitting-results-title"><div className="results-heading"><h2 id="sitting-results-title">{t('sitting_results_title')}</h2></div><div className="sitting-grid">{listings.map((listing) => <SittingCard key={listing.id} listing={listing} />)}</div>{hasMore && <div className="load-more-row"><Button onClick={() => void load(page + 1)} disabled={loadingMore} variant="ghost" aria-busy={loadingMore}>{loadingMore ? t('loading_more') : t('load_more')}</Button></div>}</section>}

      <style jsx>{`
.filters-panel{margin-bottom:var(--sp-5);padding:var(--sp-4);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);}
        .filters-heading,.results-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--sp-4);margin-bottom:var(--sp-4)}h2{margin:0;color:var(--ink);font-family:var(--font-heading);font-size:var(--text-xl)}
        .reset-filters{min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--field-label);background:transparent;border:0;border-radius: var(--r-md);font:inherit;font-size:var(--text-base);font-weight:700;cursor:pointer}.reset-filters:hover{background:var(--eyebrow-bg)}.reset-filters:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}
        .filter-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:var(--sp-2) var(--sp-3)}label{display:flex;flex-direction:column;gap:var(--sp-2);min-width:0;color:var(--text-secondary);font-size:var(--text-xs);font-weight:600}input,select{width:100%;min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--ink);background:var(--surface-2);border:1px solid var(--field-border);border-radius:var(--r-sm);font:inherit;font-size:var(--text-base);font-weight:400}input:focus-visible,select:focus-visible{outline:2px solid var(--border-focus);outline-offset:1px;border-color:var(--primary-light)}.input-wrap{position:relative;display:flex;align-items:center}.input-wrap :global(svg){position:absolute;left:var(--sp-3);color:var(--muted);pointer-events:none}.input-wrap input{padding-left:40px}
        .more-filters { grid-column: 1 / -1; }
        .more-filters summary { align-content: center; width: fit-content; min-height: var(--touch-target); color: var(--field-label); font-size: var(--text-base); font-weight: 600; cursor: pointer; }
        .more-filters summary:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .more-filters label { max-width: 22rem; }
        .results-heading{align-items:center}.result-count{margin:var(--sp-1) 0 0;color:var(--muted);font-size:var(--text-base)}.sitting-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sp-5)}.load-more-row{display:flex;justify-content:center;margin-top:var(--sp-6)}
        @media(max-width:1000px){.sitting-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:700px){.filters-panel{padding:var(--sp-3);border-radius:var(--r-lg)}}
        @media(max-width:560px){
          .filter-grid,.sitting-grid{grid-template-columns:1fr}
          .page-header { margin-bottom: var(--sp-3); padding-bottom: var(--sp-3); }
          .filters-heading { align-items: flex-start; margin-bottom: var(--sp-2); gap: var(--sp-2); }
          .filters-heading h2 { font-size: var(--text-base); }
        }
      `}</style>
    </div>
  );
}
