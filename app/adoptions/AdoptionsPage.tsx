'use client';
import { useEffect, useRef, useState } from 'react';
import { useListingFilters } from '../../lib/useListingFilters';
import { fetchAdoptions } from '../../lib/adoptionService';
import AdoptionCard from '../../components/AdoptionCard';
import FilterBar, { FilterSelect, ResultsHeading } from '../../components/FilterBar';
import SkeletonCard from '../../components/SkeletonCard';
import Button from '../../components/ui/Button';
import { useLanguage } from '../../lib/i18n';
import { areaName } from '../../lib/areaNames';
import { DISTRICTS as DISTRICT_VALUES } from '../../lib/districts';
import type { District } from '../../lib/districts';
import type { Adoption, AdoptionGender, Pet, PetType } from '../../lib/types';
import EmptyState from '../../components/ui/EmptyState';
import EmptyLinks from '../../components/ui/EmptyLinks';
import RecentListings from '../../components/RecentListings';
import HowItWorks from '../../components/ui/HowItWorks';
import Icon from '../../components/ui/icons';
import { getErrorMessage } from '../../lib/utils';

const TYPE_VALUES: PetType[] = ['Нохой', 'Муур', 'Бусад'];

export default function AdoptionsPage({ startsEmpty = false, latest = [], startQuery = '' }: { startsEmpty?: boolean; latest?: Pet[]; startQuery?: string }) {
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

      {!nothingPosted && <>
        <FilterBar title={t('adoptions_filters_title')} chosen={[district, type, gender].filter(Boolean).length}
          search={{ id: 'adoption-search', label: t('adoptions_search_label'), placeholder: t('adoptions_search_placeholder'), value: search, onChange: setSearch }} inputRef={searchInput}>
          <FilterSelect id="adoption-type" label={t('listings_type_label')} value={type} onChange={(value) => setType(value as PetType | '')}>
            <option value="">{t('filter_all_types')}</option>{TYPE_VALUES.map((value) => <option key={value} value={value}>{t(`type_${value === 'Нохой' ? 'dog' : value === 'Муур' ? 'cat' : 'other'}`)}</option>)}
          </FilterSelect>
          <FilterSelect id="adoption-gender" label={t('adoption_gender_label')} value={gender} onChange={(value) => setGender(value as AdoptionGender | '')}>
            <option value="">{t('filter_all_genders')}</option><option value="Эрэгтэй">{t('gender_male')}</option><option value="Эмэгтэй">{t('gender_female')}</option><option value="Тодорхойгүй">{t('gender_unknown')}</option>
          </FilterSelect>
          <FilterSelect id="adoption-district" label={t('listings_district_label')} value={district} onChange={(value) => setDistrict(value as District | '')}>
            <option value="">{t('filter_all_districts')}</option>{DISTRICT_VALUES.map((value) => <option key={value} value={value}>{areaName(value, lang)}</option>)}
          </FilterSelect>
        </FilterBar>
        <ResultsHeading id="adoption-results-title" title={t('adoptions_results_title')} count={resultStatus} onReset={hasFilters ? resetFilters : undefined} />
      </>}

      {pending && !nothingPosted ? (
        <div role="status" className="adoption-grid" aria-busy="true" aria-label={t('adoptions_loading_label')}>{Array.from({ length: 6 }, (_, index) => <SkeletonCard key={index} />)}</div>
      ) : loadError ? (
        <div className="state-panel state-panel--error" role="alert">
          <span className="state-panel__icon"><Icon name="alert" size={28} /></span>
          <h2>{t('adoptions_load_error_title')}</h2><p>{loadError}</p>
          <Button variant="secondary" onClick={() => void load(0)}>{t('err_retry')}</Button>
        </div>
      ) : nothingPosted || adoptions.length === 0 ? (
        <>
        <EmptyState icon={<Icon name="heart" size={30} />} title={nothingPosted ? emptyTitle : undefined} description={hasFilters ? t('empty_no_results_desc') : t('adoptions_empty_desc')}>
          {hasFilters ? <Button variant="secondary" onClick={resetFilters}>{t('adoptions_clear_filters')}</Button> : <EmptyLinks />}
        </EmptyState>
        {nothingPosted && <><HowItWorks title={t('adoptions_how_title')} steps={[
          { title: t('adoptions_how_1'), text: t('adoptions_how_1_text') },
          { title: t('adoptions_how_2'), text: t('adoptions_how_2_text') },
          { title: t('adoptions_how_3'), text: t('adoptions_how_3_text') },
        ]} /><RecentListings pets={latest} /></>}
        </>
      ) : (
        <section aria-labelledby="adoption-results-title">
          <div className="adoption-grid" onClickCapture={rememberPosition}>{adoptions.map((adoption) => <AdoptionCard key={adoption.id} adoption={adoption} />)}</div>
          {hasMore && <div className="load-more-row"><Button onClick={() => void load(page + 1)} disabled={loadingMore} variant="secondary" aria-busy={loadingMore}>{loadingMore ? t('loading_more') : t('load_more')}</Button></div>}
        </section>
      )}

      <style jsx>{`

        .adoption-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-5); }
        .load-more-row { display: flex; justify-content: center; margin-top: var(--sp-6); }
        @media (max-width: 1000px) { .adoption-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 560px) {
          .adoption-grid { grid-template-columns: 1fr; }
          .page-header { margin-bottom: var(--sp-3); padding-bottom: var(--sp-3); }
        }
      `}</style>
    </div>
  );
}
