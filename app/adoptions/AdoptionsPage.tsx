'use client';
import { useEffect, useRef, useState } from 'react';
import { useListingFilters } from '../../lib/useListingFilters';
import { fetchAdoptions } from '../../lib/adoptionService';
import AdoptionCard from '../../components/AdoptionCard';
import SkeletonCard from '../../components/SkeletonCard';
import Button from '../../components/ui/Button';
import { useLanguage } from '../../lib/i18n';
import { areaName } from '../../lib/areaNames';
import { DISTRICTS as DISTRICT_VALUES } from '../../lib/districts';
import type { District } from '../../lib/districts';
import type { Adoption, AdoptionGender, PetType } from '../../lib/types';
import EmptyState from '../../components/ui/EmptyState';
import EmptyLinks from '../../components/ui/EmptyLinks';
import RecentListings from '../../components/RecentListings';
import HowItWorks from '../../components/ui/HowItWorks';
import Icon from '../../components/ui/icons';
import { getErrorMessage } from '../../lib/utils';

const TYPE_VALUES: PetType[] = ['Нохой', 'Муур', 'Бусад'];

export default function AdoptionsPage({ startsEmpty = false, startQuery = '' }: { startsEmpty?: boolean; startQuery?: string }) {
  const { t, lang } = useLanguage();
  const { type, setType, gender, setGender, district, setDistrict, search, setSearch, query, clearAdoptionFilters } = useListingFilters(startQuery);
  const [adoptions, setAdoptions] = useState<Adoption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadedFilters, setLoadedFilters] = useState<string | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const restoreScroll = useRef<number | null>(null);
  const filtersKey = JSON.stringify([type, gender, district, search]);
  // The server already asked for these filters and found nothing.
  const [startKey] = useState(filtersKey);
  const knownEmpty = startsEmpty && loadedFilters === null && filtersKey === startKey;
  const pending = !knownEmpty && (loading || loadedFilters !== filtersKey);
  useEffect(() => {
    if (pending || loadError || restoreScroll.current == null) return;
    const y = restoreScroll.current;
    restoreScroll.current = null;
    const frame = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(frame);
  }, [pending, loadError]);
  function rememberPosition() {
    try { sessionStorage.setItem('mur-adoptions:' + query, JSON.stringify({ page, scroll: window.scrollY, time: Date.now() })); } catch { /* optional navigation memory */ }
  }
  const hasFilters = Boolean(search || type || gender || district);
  // Once used, the filters stay: clearing them must not remove the field that receives focus.
  const [filtersUsed, setFiltersUsed] = useState(hasFilters);
  if (hasFilters && !filtersUsed) setFiltersUsed(true);
  // Nothing to filter yet, so the panel would only push the message below the fold.
  const nothingPosted = !loadError && !filtersUsed && !pending && adoptions.length === 0;
  const emptyTitle = t(hasFilters ? 'empty_no_results_title' : 'adoptions_empty_title');
  const resultStatus = pending ? t('adoptions_loading_label')
    : loadError ? t('adoptions_load_error_title')
    : adoptions.length ? `${adoptions.length} ${t(adoptions.length === 1 ? 'results_count_one' : 'results_count')}` : emptyTitle;

  useEffect(() => {
    const timer = setTimeout(() => void load(0), 400);
    return () => { clearTimeout(timer); requestVersion.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  async function load(pageToLoad = 0) {
    const version = ++requestVersion.current;
    if (pageToLoad === 0) { setLoading(true); restoreScroll.current = null; }
    else setLoadingMore(true);
    setLoadError('');
    try {
      const filters = {
        type: type || undefined,
        gender: gender || undefined,
        district: district || undefined,
        search: search.trim() || undefined,
      };
      let lastPage = pageToLoad;
      let savedPage = pageToLoad;
      if (pageToLoad === 0) {
        try {
          const raw = sessionStorage.getItem('mur-adoptions:' + query);
          const saved = raw ? JSON.parse(raw) : null;
          if (saved && Date.now() - saved.time < 1800000 && Number.isInteger(saved.page) && saved.page >= 0 && saved.page <= 100 && Number.isFinite(saved.scroll) && saved.scroll >= 0) {
            savedPage = saved.page; restoreScroll.current = saved.scroll;
          }
        } catch { /* ignore invalid navigation memory */ }
      }
      const first = await fetchAdoptions({ ...filters, page: pageToLoad });
      const data = [...first.adoptions]; let more = first.hasMore;
      while (lastPage < savedPage && more && version === requestVersion.current) {
        const next = await fetchAdoptions({ ...filters, page: ++lastPage });
        data.push(...next.adoptions); more = next.hasMore;
      }
      if (version !== requestVersion.current) return;
      setAdoptions((current) => (pageToLoad === 0 ? data : [...current, ...data]));
      setHasMore(more);
      setPage(lastPage);
    } catch (error) {
      if (version !== requestVersion.current) return;
      setLoadError(getErrorMessage(error));
    } finally {
      if (version === requestVersion.current) {
        setLoadedFilters(filtersKey);
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  function resetFilters() {
    clearAdoptionFilters();
    searchInput.current?.focus();
  }

  return (
    <div className="page-shell">
      <header className="page-header page-header--split">
        <div>
        <h1>{t('adoptions_title')}</h1>
        <p>{t('adoptions_desc')}</p>
        </div>
        <Button as="link" href="/adoptions/new" variant="primary"><Icon name="plus" size={18} />{t('adoptions_new_btn_plain')}</Button>
      </header>

      {!nothingPosted && <section className="filters-panel" aria-labelledby="adoption-filters-title">
        <div className="filters-heading">
          <div><h2 id="adoption-filters-title">{t('adoptions_filters_title')}</h2><p className="result-count" role="status">{resultStatus}</p></div>
          {hasFilters && <button type="button" className="reset-filters" onClick={resetFilters}>{t('adoptions_clear_filters')}</button>}
        </div>
        <div className="filter-grid">
          <label className="search-field" htmlFor="adoption-search">
            <span>{t('adoptions_search_label')}</span>
            <span className="input-wrap"><Icon name="search" size={18} /><input ref={searchInput} id="adoption-search" type="search" placeholder={t('adoptions_search_placeholder')} value={search} onChange={(event) => setSearch(event.target.value)} /></span>
          </label>
          <label htmlFor="adoption-district"><span>{t('listings_district_label')}</span><select id="adoption-district" value={district} onChange={(event) => setDistrict(event.target.value as District | '')}><option value="">{t('filter_all_districts')}</option>{DISTRICT_VALUES.map((value) => <option key={value} value={value}>{areaName(value, lang)}</option>)}</select></label>
          <details className="more-filters">
            <summary>{t('filter_more')}{(type || gender) && ` (${Number(Boolean(type)) + Number(Boolean(gender))})`}</summary>
            <div className="secondary-filters">
              <label htmlFor="adoption-type"><span>{t('listings_type_label')}</span><select id="adoption-type" value={type} onChange={(event) => setType(event.target.value as PetType | '')}><option value="">{t('filter_all_types')}</option>{TYPE_VALUES.map((value) => <option key={value} value={value}>{t(`type_${value === 'Нохой' ? 'dog' : value === 'Муур' ? 'cat' : 'other'}`)}</option>)}</select></label>
              <label htmlFor="adoption-gender"><span>{t('adoption_gender_label')}</span><select id="adoption-gender" value={gender} onChange={(event) => setGender(event.target.value as AdoptionGender | '')}><option value="">{t('filter_all_genders')}</option><option value="Эрэгтэй">{t('gender_male')}</option><option value="Эмэгтэй">{t('gender_female')}</option><option value="Тодорхойгүй">{t('gender_unknown')}</option></select></label>
            </div>
          </details>
        </div>
      </section>}

      {pending && !nothingPosted ? (
        <section>
        <div className="results-heading"><h2>{t('adoptions_results_title')}</h2></div>
        <div className="adoption-grid" aria-busy="true" aria-label={t('adoptions_loading_label')}>{Array.from({ length: 6 }, (_, index) => <SkeletonCard key={index} />)}</div>
        </section>
      ) : loadError ? (
        <div className="state-panel state-panel--error" role="alert">
          <span className="state-panel__icon"><Icon name="alert" size={28} /></span>
          <h2>{t('adoptions_load_error_title')}</h2><p>{loadError}</p>
          <Button variant="secondary" onClick={() => void load(0)}>{t('err_retry')}</Button>
        </div>
      ) : nothingPosted || adoptions.length === 0 ? (
        <>
        <EmptyState icon={<Icon name="heart" size={30} />} title={nothingPosted ? emptyTitle : undefined} description={hasFilters ? t('empty_no_results_desc') : t('adoptions_empty_desc')}>
          {hasFilters ? <Button variant="ghost" onClick={resetFilters}>{t('adoptions_clear_filters')}</Button> : <EmptyLinks />}
        </EmptyState>
        {nothingPosted && <><HowItWorks title={t('adoptions_how_title')} steps={[
          { title: t('adoptions_how_1'), text: t('adoptions_how_1_text') },
          { title: t('adoptions_how_2'), text: t('adoptions_how_2_text') },
          { title: t('adoptions_how_3'), text: t('adoptions_how_3_text') },
        ]} /><RecentListings /></>}
        </>
      ) : (
        <section aria-labelledby="adoption-results-title">
          <div className="results-heading"><h2 id="adoption-results-title">{t('adoptions_results_title')}</h2></div>
          <div className="adoption-grid" onClickCapture={rememberPosition}>{adoptions.map((adoption) => <AdoptionCard key={adoption.id} adoption={adoption} />)}</div>
          {hasMore && <div className="load-more-row"><Button onClick={() => void load(page + 1)} disabled={loadingMore} variant="ghost" aria-busy={loadingMore}>{loadingMore ? t('loading_more') : t('load_more')}</Button></div>}
        </section>
      )}

      <style jsx>{`


        .filters-panel {margin-bottom:var(--sp-5);padding:var(--sp-4); background: var(--card); border: 1px solid var(--line);border-radius:var(--r-lg); }
        .filters-heading, .results-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--sp-4); margin-bottom: var(--sp-4); }

        h2 { margin: 0; color: var(--ink); font-family: var(--font-heading); font-size: var(--text-xl); }
        .reset-filters { min-height: var(--touch-target); padding: var(--sp-2) var(--sp-3); color: var(--field-label); background: transparent; border: 0; border-radius: var(--r-md); font: inherit; font-size: var(--text-base); font-weight: 700; cursor: pointer; }
        .reset-filters:hover { background: var(--eyebrow-bg); }
        .reset-filters:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .filter-grid { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: var(--sp-2) var(--sp-3); }
        .more-filters { grid-column: 1 / -1; }
        .more-filters summary { align-content: center; width: fit-content; min-height: var(--touch-target); color: var(--field-label); font-size: var(--text-base); font-weight: 600; cursor: pointer; }
        .more-filters summary:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
        .secondary-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-3); }
        label { display: flex; flex-direction: column; gap: var(--sp-2); min-width: 0; color: var(--text-secondary); font-size: var(--text-xs); font-weight: 600; }
        input, select { width: 100%; min-height: var(--touch-target); padding: var(--sp-2) var(--sp-3); color: var(--ink); background: var(--surface-2); border: 1px solid var(--field-border); border-radius: var(--r-sm); font: inherit; font-size: var(--text-base); font-weight: 400; }
        input:focus-visible, select:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 1px; border-color: var(--primary-light); }
        .input-wrap { position: relative; display: flex; align-items: center; }
        .input-wrap :global(svg) { position: absolute; left: var(--sp-3); color: var(--muted); pointer-events: none; }
        .input-wrap input { padding-left: 40px; }
        .results-heading { align-items: center; margin-bottom: var(--sp-4); }
        .result-count { margin: var(--sp-1) 0 0; color: var(--muted); font-size: var(--text-base); }
        .adoption-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-5); }
        .load-more-row { display: flex; justify-content: center; margin-top: var(--sp-6); }
        @media (max-width: 1000px) { .adoption-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 700px) { .filters-panel {padding:var(--sp-3); border-radius: var(--r-lg); } }
        @media (max-width: 560px) {
          .filter-grid, .adoption-grid { grid-template-columns: 1fr; }
          .page-header { margin-bottom: var(--sp-3); padding-bottom: var(--sp-3); }
          .filters-heading { align-items: flex-start; margin-bottom: var(--sp-2); gap: var(--sp-2); }
          .filters-heading h2 { font-size: var(--text-base); }
        }
      `}</style>
    </div>
  );
}
