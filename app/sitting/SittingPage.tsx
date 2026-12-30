'use client';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n';
import { areaName } from '../../lib/areaNames';
import { fetchSittingListings } from '../../lib/sittingService';
import SittingCard from '../../components/SittingCard';
import FilterBar, { FilterSelect, ResultsHeading } from '../../components/FilterBar';
import SkeletonCard from '../../components/SkeletonCard';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import EmptyLinks from '../../components/ui/EmptyLinks';
import RecentListings from '../../components/RecentListings';
import HowItWorks from '../../components/ui/HowItWorks';
import Icon from '../../components/ui/icons';
import { DISTRICTS } from '../../lib/districts';
import { getErrorMessage } from '../../lib/utils';
import type { Pet, SittingListing, SittingPetType } from '../../lib/types';
import type { District } from '../../lib/districts';

const TYPE_VALUES: SittingPetType[] = ['Нохой', 'Муур', 'Бусад', 'Бүгд'];

export default function SittingPage({ startsEmpty = false, latest = [] }: { startsEmpty?: boolean; latest?: Pet[] }) {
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

      {!nothingPosted && <>
        <FilterBar title={t('sitting_filters_title')} chosen={[district, petType].filter(Boolean).length}
          search={{ id: 'sitting-search', label: t('sitting_search_label'), placeholder: t('sitting_search_placeholder'), value: search, onChange: setSearch }} inputRef={searchInput}>
          <FilterSelect id="sitting-type" label={t('listings_type_label')} value={petType} onChange={(value) => setPetType(value as SittingPetType | '')}>
            <option value="">{t('filter_all_types')}</option>{TYPE_VALUES.map((value) => <option key={value} value={value}>{typeLabel(value)}</option>)}
          </FilterSelect>
          <FilterSelect id="sitting-district" label={t('listings_district_label')} value={district} onChange={(value) => setDistrict(value as District | '')}>
            <option value="">{t('filter_all_districts')}</option>{DISTRICTS.map((value) => <option key={value} value={value}>{areaName(value, lang)}</option>)}
          </FilterSelect>
        </FilterBar>
        <ResultsHeading id="sitting-results-title" title={t('sitting_results_title')} count={resultStatus} onReset={hasFilters ? resetFilters : undefined} />
      </>}

      {pending && !nothingPosted ? <div role="status" className="sitting-grid" aria-busy="true" aria-label={t('sitting_loading_label')}>{Array.from({ length: 6 }, (_, index) => <SkeletonCard key={index} />)}</div>
        : loadError ? <div className="state-panel state-panel--error" role="alert"><span className="state-panel__icon"><Icon name="alert" size={28} /></span><h2>{t('sitting_load_error_title')}</h2><p>{loadError}</p><Button variant="secondary" onClick={() => void load(0)}>{t('err_retry')}</Button></div>
        : nothingPosted || listings.length === 0 ? <><EmptyState icon={<Icon name="home" size={30} />} title={nothingPosted ? emptyTitle : undefined} description={hasFilters ? t('empty_no_results_desc') : t('sitting_empty_desc')}>{hasFilters ? <Button variant="secondary" onClick={resetFilters}>{t('sitting_clear_filters')}</Button> : <EmptyLinks />}</EmptyState>
        {nothingPosted && <><HowItWorks title={t('sitting_how_title')} steps={[
          { title: t('sitting_how_1'), text: t('sitting_how_1_text') },
          { title: t('sitting_how_2'), text: t('sitting_how_2_text') },
          { title: t('sitting_how_3'), text: t('sitting_how_3_text') },
        ]} /><RecentListings pets={latest} /></>}</>
        : <section aria-labelledby="sitting-results-title"><div className="sitting-grid">{listings.map((listing) => <SittingCard key={listing.id} listing={listing} />)}</div>{hasMore && <div className="load-more-row"><Button onClick={() => void load(page + 1)} disabled={loadingMore} variant="secondary" aria-busy={loadingMore}>{loadingMore ? t('loading_more') : t('load_more')}</Button></div>}</section>}

      <style jsx>{`
        .sitting-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sp-5)}.load-more-row{display:flex;justify-content:center;margin-top:var(--sp-6)}
        @media(max-width:1000px){.sitting-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:560px){
          .sitting-grid{grid-template-columns:1fr}
          .page-header { margin-bottom: var(--sp-3); padding-bottom: var(--sp-3); }
        }
      `}</style>
    </div>
  );
}
