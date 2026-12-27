'use client';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent } from 'react';
import { fetchPets, fetchPetMatches, rankBySimilarity } from '../../lib/petService';
import { getImageEmbeddings, getImageHash } from '../../lib/similarity';
import { HIGH_LISTING_PHOTO_SIMILARITY, MIN_LISTING_PHOTO_SIMILARITY, PRIMARY_LISTING_PHOTO_SIMILARITY } from '../../lib/imageEmbedding';
import { findSameListingPhotos, prepareListingCover } from '../../lib/listingPhotoMatch';
import PetCard from '../../components/PetCard';
import ListingInvite from '../../components/ListingInvite';
import NotifySubscribe from '../../components/NotifySubscribe';
import VolunteerBadge from '../../components/VolunteerBadge';
import SkeletonCard from '../../components/SkeletonCard';
import LoginModal from '../../components/LoginModal';
import Button from '../../components/ui/Button';
import Link from 'next/link';
import { useLanguage } from '../../lib/i18n';
import { areaName } from '../../lib/areaNames';
import { DISTRICTS as DISTRICT_VALUES } from '../../lib/districts';
import type { District } from '../../lib/districts';
import type { Pet, PetStatus, PetType } from '../../lib/types';
import { getErrorMessage } from '../../lib/utils';
import { saveSearch } from '../../lib/listingService';
import { useAuth } from '../../lib/useAuth';
import { useToast } from '../../components/Toast';
import Icon from '../../components/ui/icons';
import { isSeenVisit, listingFilterPath, useListingFilters } from '../../lib/useListingFilters';
import type { FirstListings } from '../../lib/firstListings';
import { rememberListingPosition, takeListingReturnPosition } from '../../lib/listingPosition';

// Шүүлтүүрийн "Бүгд" сонголт (хоосон) 9 дүүргийн өмнө явна
const DISTRICTS: (District | '')[] = ['', ...DISTRICT_VALUES];
const NO_PETS: Pet[] = [];

type SelectedPhoto = { file: File };

type PhotoSearchWork = {
  selection: SelectedPhoto;
  controller: AbortController;
  cover?: ReturnType<typeof prepareListingCover>;
  similarity?: Promise<[number[][], string]>;
};

type ImageMatch = { query: string; selection: SelectedPhoto } & (
  | { phase: 'database' | 'same-photos'; pets: Pet[] }
  | { phase: 'browser'; embeddings: number[][] }
  | { phase: 'error' }
);

type ListingResult = { query: string } & (
  // `partial`: the server's cards, shown until the browser has the complete ones.
  | { phase: 'ready'; pets: Pet[]; page: number; hasMore: boolean; partial?: boolean }
  | { phase: 'error' }
);

export default function ListingsPage({ serverQuery = '', first = null }: { serverQuery?: string; first?: FirstListings | null }) {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const showToast = useToast();
  const { status, type, district, search, query, setStatus, setType, setDistrict, setSearch, clearPetFilters } = useListingFilters(serverQuery);
  const [results, setResults] = useState<ListingResult | null>(first && { query: serverQuery, phase: 'ready', ...first, page: 0, partial: true });
  const [pagination, setPagination] = useState<{ query: string; phase: 'loading' | 'error' } | null>(null);
  const [match, setMatch] = useState<ImageMatch | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<SelectedPhoto | null>(null);
  const [includeWeaker, setIncludeWeaker] = useState(false);
  const [photoProgress, setPhotoProgress] = useState('');
  const [savingSearch, setSavingSearch] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const closeLogin = useCallback(() => setShowLogin(false), []);
  const [showPhotoSearch, setShowPhotoSearch] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const photoWork = useRef<PhotoSearchWork | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const checkedReturn = useRef(false);
  const positionToRestore = useRef<{ query: string; page: number; scroll: number } | null>(null);
  const started = useRef(false);
  const partial = results?.phase === 'ready' && Boolean(results.partial)
    && listingFilterPath('/listings', query) === listingFilterPath('/listings', results.query);
  const currentResult = partial || results?.query === query ? results : null;
  const currentPage = currentResult?.phase === 'ready' ? currentResult : null;
  const pets = currentPage?.pets ?? NO_PETS;
  const loading = currentResult === null;
  const loadError = currentResult?.phase === 'error';
  const currentPagination = pagination?.query === query ? pagination.phase : null;
  const loadingMore = currentPagination === 'loading';
  const loadMoreFailed = currentPagination === 'error';
  useEffect(() => {
    if (checkedReturn.current) return;
    checkedReturn.current = true;
    const initialQuery = window.location.search;
    const position = takeListingReturnPosition(listingFilterPath('/listings', initialQuery));
    if (position) positionToRestore.current = { query: initialQuery, ...position };
  }, []);
  useEffect(() => {
    const saved = positionToRestore.current;
    if (saved?.query !== query || !currentPage) return;
    if (currentPage.page < saved.page && (partial || currentPage.hasMore)) return;
    const frame = requestAnimationFrame(() => {
      if (positionToRestore.current !== saved) return;
      positionToRestore.current = null;
      window.scrollTo({ top: saved.scroll, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [currentPage, partial, query]);

  function rememberCardPosition(event: MouseEvent) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>('a[href^="/pets/"]');
    if (link) rememberListingPosition(listingFilterPath('/listings', query), link.pathname.slice('/pets/'.length), currentPage?.page ?? 0);
  }
  const selectedFilters = [status, type, district].filter(Boolean).length;
  const hasFilters = Boolean(selectedFilters || search.trim());
  if (user && showLogin) setShowLogin(false);
  if (match && match.query !== query) {
    setMatch(null);
    setIncludeWeaker(false);
  }
  const activeMatch = match?.query === query && match.selection === selectedPhoto ? match : null;
  const matching = selectedPhoto !== null && activeMatch === null;
  const pendingResults = loading || matching;
  const photoResults = useMemo(() => {
    if (activeMatch?.phase === 'same-photos') {
      return { primary: activeMatch.pets, additional: NO_PETS, onlyWeak: false };
    }
    const candidates = activeMatch?.phase === 'database' ? activeMatch.pets
      : activeMatch?.phase === 'browser' ? rankBySimilarity(activeMatch.embeddings, pets) : null;
    if (!candidates) return null;
    const primary: Pet[] = [];
    const additional: Pet[] = [];
    for (const pet of candidates) {
      const score = pet.similarity ?? 0;
      if (score >= PRIMARY_LISTING_PHOTO_SIMILARITY) primary.push(pet);
      else if (score >= MIN_LISTING_PHOTO_SIMILARITY) additional.push(pet);
    }
    // If these are the only leads, show them immediately instead of hiding them.
    if (!primary.length) return { primary: additional, additional: NO_PETS, onlyWeak: additional.length > 0 };
    return { primary, additional, onlyWeak: false };
  }, [activeMatch, pets]);
  const hasImageResults = Boolean(photoResults?.primary.length);
  const visiblePets = photoResults?.primary.length
    ? includeWeaker && photoResults.additional.length
      ? [...photoResults.primary, ...photoResults.additional]
      : photoResults.primary
    : pets;
  // Someone who came to report an animal they saw, not to look for their own.
  const seen = isSeenVisit(query);
  const emptyTitle = t(hasFilters ? 'empty_no_results_title' : 'empty_no_posts_title');
  const resultCount = `${visiblePets.length} ${t(visiblePets.length === 1 ? 'results_count_one' : 'results_count')}`;
  const photoError = activeMatch?.phase === 'error' ? t('listings_match_error') : '';
  const photoStatus = matching ? photoProgress || t('listings_match_searching')
    : photoError ? (pets.length ? `${photoError} ${t('listings_match_regular_results')}` : photoError)
    : !photoResults ? ''
    : !hasImageResults ? t(pets.length ? 'listings_match_none_keep' : 'listings_match_none')
    : activeMatch?.phase === 'same-photos' ? t('match_same_photo')
    : photoResults.onlyWeak ? `${t('listings_match_only_weak')} (${visiblePets.length})`
    : `${visiblePets.length} ${t(visiblePets.length === 1 ? 'match_results_one' : 'match_results')}`;
  const resultStatus = photoStatus || (loading ? t('listings_loading')
    : loadError ? ''
    : visiblePets.length === 0 ? emptyTitle : resultCount);

  function photoMatchLabel(pet: Pet) {
    if (!hasImageResults) return undefined;
    if (activeMatch?.phase === 'same-photos') return t('listings_card_same_photo');
    return t((pet.similarity ?? 0) >= HIGH_LISTING_PHOTO_SIMILARITY
      ? 'listings_card_similar_photo' : 'listings_card_slightly_similar_photo');
  }

  useEffect(() => {
    // Шүүлтүүр өөрчлөгдөхөд эхний хуудаснаас дахин ачаална
    const timer = setTimeout(() => load(0), started.current ? 400 : 0);
    started.current = true;
    return () => { clearTimeout(timer); requestVersion.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => () => photoWork.current?.controller.abort(), []);

  async function load(pageToLoad = 0) {
    const version = ++requestVersion.current;
    if (pageToLoad === 0) {
      if (positionToRestore.current?.query !== query) positionToRestore.current = null;
      if (!partial) setResults(null);
    }
    const saved = positionToRestore.current;
    const targetPage = saved?.query === query ? Math.max(pageToLoad, saved.page) : pageToLoad;
    setPagination(pageToLoad > 0 ? { query, phase: 'loading' } : null);
    const filters = {
      status: status || undefined,
      type: type || undefined,
      district: district || undefined,
      search: search || undefined,
    };
    const data: Pet[] = [];
    let lastPage = pageToLoad - 1;
    let hasMore = true;
    let pageFailed = false;
    try {
      while (lastPage < targetPage && hasMore) {
        const next = await fetchPets({ ...filters, page: lastPage + 1 });
        if (version !== requestVersion.current) return;
        data.push(...next.pets);
        lastPage += 1;
        hasMore = next.hasMore;
      }
    } catch {
      if (version !== requestVersion.current) return;
      if (pageToLoad === 0 && lastPage < 0) {
        setResults({ query, phase: 'error' });
        return;
      }
      pageFailed = true;
    }
    if (lastPage >= pageToLoad) {
      setResults(previous => ({
        query,
        phase: 'ready',
        pets: pageToLoad > 0 && previous?.phase === 'ready' && previous.query === query
          ? [...previous.pets, ...data]
          : data,
        page: lastPage,
        hasMore,
      }));
    }
    setPagination(pageFailed ? { query, phase: 'error' } : null);
  }

  async function handleSaveSearch() {
    if (!hasFilters) {
      showToast(t('listings_save_filter_required'), 'info');
      return;
    }
    if (!user) {
      setShowLogin(true);
      return;
    }
    setSavingSearch(true);
    try {
      await saveSearch({ status: status || undefined, petType: type || undefined, district: district || undefined, searchText: search || undefined });
      showToast(t('listings_save_success'), 'success');
    } catch (reason) { showToast(getErrorMessage(reason), 'error'); }
    finally { setSavingSearch(false); }
  }

  function handleLoadMore() {
    if (loadingMore || partial || !currentPage?.hasMore) return;
    void load(currentPage.page + 1);
  }

  function handleClearFilters() {
    clearPetFilters();
    searchInput.current?.focus();
  }

  function handleMatchUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    photoWork.current?.controller.abort();
    const selection = { file };
    photoWork.current = { selection, controller: new AbortController() };
    setSelectedPhoto(selection);
    setIncludeWeaker(false);
    setPhotoProgress('');
    setMatch(null);
  }

  const runPhotoSearch = useEffectEvent(async (work: PhotoSearchWork, signal: AbortSignal) => {
    const { selection, controller } = work;
    const filters = {
      status: status || undefined,
      type: type || undefined,
      district: district || undefined,
      search: search || undefined,
    };
    const key = { query, selection };
    try {
      work.cover ??= prepareListingCover(selection.file);
      const cover = await work.cover;
      if (signal.aborted) return;
      const samePhotos = await findSameListingPhotos(cover, pets, filters, signal);
      if (signal.aborted) return;
      if (samePhotos.length) {
        setMatch({ ...key, phase: 'same-photos', pets: samePhotos });
        return;
      }
      work.similarity ??= Promise.all([
        getImageEmbeddings(selection.file, progress => {
          if (!controller.signal.aborted) setPhotoProgress(progress);
        }, controller.signal),
        getImageHash(selection.file),
      ]).catch(error => {
        work.similarity = undefined;
        throw error;
      }).finally(() => {
        if (!controller.signal.aborted) setPhotoProgress('');
      });
      const [embeddings, imageHash] = await work.similarity;
      if (signal.aborted) return;
      const databaseMatches = await fetchPetMatches({
        ...filters,
        embeddings,
        imageHash,
        signal,
      });
      if (signal.aborted) return;
      setMatch(databaseMatches === null
        ? { ...key, phase: 'browser', embeddings }
        : { ...key, phase: 'database', pets: databaseMatches });
    } catch {
      if (signal.aborted) return;
      setMatch({ ...key, phase: 'error' });
    }
  });

  useEffect(() => {
    const work = photoWork.current;
    if (loading || partial || !work || work.selection !== selectedPhoto) return;
    const request = new AbortController();
    void runPhotoSearch(work, AbortSignal.any([request.signal, work.controller.signal]));
    return () => request.abort();
  }, [query, loading, partial, selectedPhoto]);

  function clearImageMatch() {
    searchInput.current?.focus();
    photoWork.current?.controller.abort();
    photoWork.current = null;
    setSelectedPhoto(null);
    setPhotoProgress('');
    setMatch(null);
  }

  return (
    <div onClickCapture={rememberCardPosition} className="page-shell">
      <div className="page-header">
        <h1>{t(seen ? 'listings_seen_title' : 'listings_title')}</h1>
        <p className="listings-intro">{t(seen ? 'listings_seen_desc' : 'listings_desc')}</p>
      </div>

      {seen && <p className="seen-hint"><Icon name="eye" size={20} aria-hidden="true" /><span>{t('listings_seen_hint')}</span></p>}

      <section className="filters-panel content-panel" aria-labelledby="listings-filters-heading">
        <h2 id="listings-filters-heading" className="sr-only">{t('listings_filters_label')}</h2>
        <div className={`filter-bar${showFilters ? ' open' : ''}`}>
          <label className="filter-field filter-field--search">
            <span className="filter-label">{t('listings_search_label')}</span>
            <span className="search-control">
              <Icon name="search" size={18} aria-hidden="true" />
              <input
                ref={searchInput}
                type="search"
                placeholder={t('search_placeholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="filter"
              />
            </span>
          </label>
          <button type="button" className="photo-toggle" aria-expanded={showPhotoSearch} aria-controls="match-upload-panel" onClick={() => setShowPhotoSearch(!showPhotoSearch)}>
            <Icon name="camera" size={16} aria-hidden="true" /> {t('listings_photo_search')}
          </button>
          <button type="button" className="filter-toggle" aria-expanded={showFilters} aria-controls="listing-status listing-type listing-district" onClick={() => setShowFilters(!showFilters)}>
            {t('listings_filters_toggle')}{selectedFilters > 0 && ` (${selectedFilters})`}
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <label className="filter-field filter-field--extra">
            <span className="filter-label">{t('listings_status_label')}</span>
            <select id="listing-status" className="filter" value={status} onChange={(e) => setStatus(e.target.value as PetStatus | '')}>
              <option value="">{t('listings_all_statuses')}</option>
              <option value="lost">{t('filter_lost')}</option>
              <option value="found">{t('filter_found')}</option>
            </select>
          </label>
          <label className="filter-field filter-field--extra">
            <span className="filter-label">{t('listings_type_label')}</span>
            <select id="listing-type" className="filter" value={type} onChange={(e) => setType(e.target.value as PetType | '')}>
              <option value="">{t('filter_all_types')}</option>
              <option value="Нохой">{t('type_dog')}</option>
              <option value="Муур">{t('type_cat')}</option>
              <option value="Бусад">{t('type_other')}</option>
            </select>
          </label>
          <label className="filter-field filter-field--extra filter-field--district">
            <span className="filter-label">{t('listings_district_label')}</span>
            <select id="listing-district" className="filter" value={district} onChange={(e) => setDistrict(e.target.value as District | '')}>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>{d ? areaName(d, lang) : t('filter_all_districts')}</option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <section id="match-upload-panel" className={`match-upload${showPhotoSearch ? ' open' : ''}`} aria-labelledby="match-upload-heading">
        <div className="match-heading">
          <div>
            <h2 id="match-upload-heading">{t('listings_match_group')}</h2>
            <p>{t('match_label')}</p>
            <p className="match-note">{t('listings_match_privacy')}</p>
          </div>
        </div>
        <input
          type="file" id="match-file" accept="image/*"
          onChange={handleMatchUpload} disabled={matching} className="file-input"
          aria-label={t('listings_match_file_label')}
        />
        <div className="match-actions">
          <Button as="label" htmlFor="match-file" variant="ghost">
            <Icon name="camera" size={16} aria-hidden="true" /> {t('listings_match_file_label')}
          </Button>
        </div>
      </section>

      <div className={selectedPhoto ? 'photo-search-summary' : undefined}>
        {selectedPhoto && (
          <div className="photo-search-heading">
            <p>{t('listings_match_active_photo')} <bdi>{selectedPhoto.file.name}</bdi></p>
            <Button variant="ghost" size="sm" onClick={clearImageMatch}>{t(matching ? 'match_cancel' : 'listings_match_clear')}</Button>
          </div>
        )}
        <p className={photoStatus ? `results-status match-status${photoError ? ' err' : hasImageResults && !photoResults?.onlyWeak ? ' success' : ''}` : 'sr-only results-status'} role="status">{resultStatus}</p>
        {activeMatch?.phase === 'browser' && <p className="match-note">{t('match_browser_fallback')}</p>}
        {photoResults && photoResults.additional.length > 0 && (
          <div className="match-more">
            <Button variant="ghost" aria-expanded={includeWeaker} aria-controls="listing-results"
              onClick={() => setIncludeWeaker(value => !value)}>
              {t(includeWeaker ? 'listings_match_show_less' : 'listings_match_show_more')} ({photoResults.additional.length})
            </Button>
          </div>
        )}
      </div>
      <section id="listing-results" className="results-section" aria-label={t('listings_results_region')} aria-busy={pendingResults || loadingMore}>
      {loadError ? (
        <div className="state-panel state-panel--error" role="alert">
          <span className="state-panel__icon" aria-hidden="true"><Icon name="alert" size={28} /></span>
          <h2>{t('listings_load_failed')}</h2>
          <p>{t('report_try_connection')}</p>
          <Button variant="secondary" onClick={() => void load(0)}>{t('err_retry')}</Button>
        </div>
      ) : pendingResults ? (
        <div className="listings-grid" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : visiblePets.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 48 48" fill="currentColor" focusable="false">
              <ellipse cx="24" cy="30" rx="11" ry="9" /><circle cx="10" cy="18" r="5.5" /><circle cx="38" cy="18" r="5.5" /><circle cx="17" cy="8" r="5" /><circle cx="31" cy="8" r="5" />
            </svg>
          </div>
          <p className="empty-title">{emptyTitle}</p>
          <p className="empty-desc">
            {hasFilters ? t('empty_no_results_desc') : t('empty_no_posts_desc')}
          </p>
          <div className="empty-actions">
            {hasFilters ? (
              <>
                <Button variant="primary" onClick={handleClearFilters}>{t('listings_clear_filters')}</Button>
                {seen && <Button as="link" href="/report-found" variant="ghost">{t('nav_report_found')}</Button>}
              </>
            ) : (
              <>
                <Button as="link" href="/report-lost" variant="primary">{t('nav_report_lost')}</Button>
                <Button as="link" href="/report-found" variant="ghost">{t('nav_report_found')}</Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          {!hasImageResults && <p className="result-count">{resultCount}</p>}
          {hasImageResults && <p className="match-review">{t('listings_match_review')}</p>}
          <div className={`listings-grid${seen ? ' listings-grid--seen' : ''}`}>
            {visiblePets.map((pet, index) => <PetCard key={pet.id} pet={pet} photoMatchLabel={photoMatchLabel(pet)} priority={index === 0} />)}
            {!selectedPhoto && (seen || (!currentPage?.hasMore && visiblePets.length < 3)) && <ListingInvite beside={visiblePets.length} seen={seen} />}
          </div>
          {currentPage?.hasMore && !(hasImageResults && (activeMatch?.phase === 'database' || activeMatch?.phase === 'same-photos')) && (
            <div className="load-more-wrap">
              {loadMoreFailed && <p className="load-more-error" role="alert">{t('listings_more_error')}</p>}
              <Button onClick={handleLoadMore} disabled={loadingMore || partial} variant="ghost">
                {t(loadingMore ? 'loading_more' : loadMoreFailed ? 'err_retry' : 'load_more')}
              </Button>
            </div>
          )}
        </>
      )}
      </section>

      <div className="filter-actions">
        <Button variant="ghost" onClick={() => void handleSaveSearch()} disabled={savingSearch} aria-busy={savingSearch}>
          <Icon name="heart" size={16} aria-hidden="true" />
          {savingSearch ? t('listings_saving_search') : t('listings_save_search')}
        </Button>
        <Link href="/saved" className="text-link saved-link">{t('listings_saved_link')}<Icon name="arrowRight" size={16} /></Link>
      </div>
      {district && (
        <div className="district-tools">
          <VolunteerBadge district={district} />
          <NotifySubscribe district={district} />
        </div>
      )}
      {showLogin && !user && <LoginModal description={t('listings_save_login')} onClose={closeLogin} />}

      <style jsx>{`
        .sr-only {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .page-header { margin-bottom: var(--sp-4); padding-bottom: var(--sp-4); }
        .filter-toggle { display: none; }
        .filter-toggle, .photo-toggle {
          align-items: center; gap: var(--sp-2); min-height: var(--touch-target);
          padding: var(--sp-2); cursor: pointer; color: var(--text-primary);
          border: 1px solid var(--field-border); border-radius: var(--r-sm); background: var(--card);
          font-size: var(--text-xs); font-weight: 600;
        }
        .photo-toggle { display: inline-flex; padding-inline: var(--sp-3); white-space: nowrap; font-size: var(--text-base); border-radius: var(--r-md); }
        .photo-toggle:hover { border-color: var(--muted); }
        .match-upload:not(.open) { display: none; }
        .match-actions :global(.btn-base) {
          min-height: var(--touch-target); border-radius: var(--r-md); color: var(--text-primary);
        }
        .filters-panel { margin-bottom: var(--sp-2); padding: var(--sp-3); border-radius: var(--r-md); box-shadow: none; }
        .filters-panel .filter-bar {
          display: grid; grid-template-columns: minmax(220px, 1.6fr) auto repeat(3, minmax(140px, 1fr));
          align-items: end; gap: var(--sp-2) var(--sp-3); margin: 0;
        }
        .filter-field { display: grid; min-width: 0; gap: var(--sp-1); }
        .filter-label { color: var(--text-secondary); font-size: var(--text-xs); font-weight: 600; }
        .filter-field .filter { width: 100%; min-width: 0; margin: 0; }
        .search-control {
          display: flex; align-items: center; min-height: var(--touch-target); padding-inline: var(--sp-3);
          color: var(--text-tertiary); background: var(--card); border: 1px solid var(--field-border);
          border-radius: var(--r-sm); transition: border-color var(--dur-fast) ease;
        }
        .search-control:hover { border-color: var(--muted); }
        .search-control:focus-within { border-color: var(--border-focus); box-shadow: 0 0 0 3px rgba(98, 91, 246, 0.12); }
        .search-control .filter { min-height: 41px; padding: var(--sp-2); border: 0; background: transparent; box-shadow: none; }
        .search-control .filter:placeholder-shown { text-overflow: ellipsis; }
        .search-control .filter:focus-visible { outline: none; box-shadow: none; }
        .filter-actions {
          display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3);
          flex-wrap: wrap; margin: var(--sp-4) 0;
        }
        .district-tools { display: grid; gap: var(--sp-2); margin-bottom: var(--sp-4); }
        .match-upload {
          display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center;
          gap: var(--sp-3) var(--sp-4); margin-bottom: var(--sp-4); padding: var(--sp-4);
          background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-md);
        }
        .match-heading { min-width: 0; }
        .match-heading h2 { margin-bottom: var(--sp-1); font-size: var(--text-base); font-weight: 600; }
        .match-heading p, .match-note { max-width: 62ch; color: var(--text-secondary); font-size: var(--text-xs); line-height: 1.5; }
        .match-note { margin-top: var(--sp-2); }
        .match-review {
          padding: var(--sp-3) var(--sp-4); color: var(--text-primary);
          background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-sm);
          font-size: var(--text-xs); font-weight: 600; line-height: 1.5;
        }
        .match-actions { display: flex; align-items: center; justify-content: flex-end; gap: var(--sp-2); flex-wrap: wrap; }
        .photo-search-summary { margin-bottom: var(--sp-3); }
        .photo-search-heading {
          display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
          gap: var(--sp-1) var(--sp-3); margin-bottom: var(--sp-2);
        }
        .photo-search-heading p { min-width: 0; margin: 0; font-size: var(--text-base); overflow-wrap: anywhere; }
        .photo-search-heading bdi { font-weight: 600; }
        .file-input {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .file-input:focus-visible ~ .match-actions :global(label) { outline: 2.5px solid var(--border-focus); outline-offset: 2px; }
        .file-input:disabled ~ .match-actions :global(label) { opacity: 0.55; cursor: not-allowed; }
        .seen-hint { display: flex; align-items: flex-start; gap: var(--sp-2); margin: 0 0 var(--sp-3); padding: var(--sp-3); color: var(--text-primary); background: var(--surface-3); border-radius: var(--r-sm); font-size: var(--text-base); line-height: 1.5; }
        .seen-hint :global(svg) { flex: none; }
        .match-status {
          display: flex; align-items: center; min-height: 36px; padding: var(--sp-2) var(--sp-3);
          color: var(--text-secondary); background: var(--surface-2); border-radius: var(--r-sm);
          font-size: var(--text-xs); line-height: 1.5;
        }
        .match-more { margin-top: var(--sp-2); }
        .match-more :global(.btn-base) { max-width: 100%; white-space: normal; }
        .match-status.err { color: var(--alert); background: color-mix(in srgb, var(--alert) 8%, var(--surface-2)); }
        .match-status.success { color: var(--success-text); background: var(--success-bg); }
        .results-section { min-height: 240px; }
        .listings-grid {
          display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: stretch; gap: var(--sp-5); margin-top: var(--sp-4);
        }
        /* Reporting is the reason for this visit, so its button leads. */
        .listings-grid.listings-grid--seen :global(.card-actions .card-sighting) { color: var(--text-on-accent); background: var(--primary-dark); border-color: var(--primary-dark); }
        .listings-grid.listings-grid--seen :global(.card-actions .card-sighting:hover) { background: color-mix(in srgb, var(--primary-dark) 88%, #000); }
        @media (max-width: 980px) {
          .filters-panel .filter-bar { grid-template-columns: repeat(6, minmax(0, 1fr)); }
          .filter-field--search { grid-column: span 4; }
          .photo-toggle, .filter-field--extra { grid-column: span 2; }
          .photo-toggle { justify-content: center; }
        }
        @media (max-width: 900px) {
          .listings-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-4); }
          .match-upload { grid-template-columns: 1fr; }
          .match-actions { justify-content: flex-start; }
        }
        @media (max-width: 600px) {
          .listings-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 767px), (orientation: landscape) and (max-height: 480px) {
          .page-header { margin-bottom: var(--sp-2); padding-bottom: var(--sp-2); }
          .listings-intro { display: none; }
          .page-header h1 { margin: 0; }
          .filter-toggle { display: inline-flex; }
          .photo-toggle { padding-inline: var(--sp-2); font-size: var(--text-xs); }
          .filters-panel { padding: var(--sp-2); }
          .filters-panel .filter-bar { position: relative; display: flex; flex-wrap: wrap; gap: var(--sp-2); }
          .filter-field--search { flex: 1 1 calc(100% - 290px); }
          .filter-field--extra { flex: 1 1 30%; }
          .filter-field select:not([multiple]):not([size]) { padding-inline: var(--sp-2) var(--sp-5); background-position-x: calc(100% - 6px); font-size: var(--text-xs); }
          .filter-toggle { flex: 0 0 auto; white-space: nowrap; }
          .filter-toggle[aria-expanded='true'] svg { transform: rotate(180deg); }
          .filter-bar:not(.open) .filter-field--extra { display: none; }
          .filter-actions { gap: var(--sp-1) var(--sp-2); }
          .filter-actions :global(.btn-base) { padding-inline: var(--sp-2); }
          .match-upload { padding: var(--sp-3); border-radius: var(--r-md); }
          .match-actions { align-items: stretch; flex-direction: column; }
          .match-actions :global(.btn-base) { width: 100%; white-space: normal; text-align: center; }
          .match-status { font-size: var(--text-xs); }
        }
        /* On a phone the photo search shares the line of the search label. */
        @media (max-width: 480px) {
          .filter-field--search { flex-basis: calc(100% - 150px); gap: 0; }
          .filter-field--search .filter-label { display: flex; align-items: center; min-height: var(--touch-target); }
          .photo-toggle { position: absolute; top: 0; right: 0; color: var(--field-label); background: transparent; border-color: transparent; }
          .filter-field--extra { flex-basis: 40%; }
          .filter-field--district { flex-basis: 100%; }
        }
        @media (max-width: 360px) {
          .filter-field:not(.filter-field--search) .filter-label {
            position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
            overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap;
          }
        }
        .empty-state {
          text-align: center; padding: var(--sp-7) var(--sp-5); margin-top: var(--sp-2);
          background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-md);
        }
        .empty-actions :global([data-variant="primary"]) { background: var(--primary-dark); box-shadow: none; }
        @media (max-width: 640px) {
          .empty-state { padding: var(--sp-7) var(--sp-4); margin-top: var(--sp-3); }
        }
        @media (max-width: 480px), (orientation: landscape) and (max-height: 480px) {
          .empty-state { padding: var(--sp-3); margin-top: 0; }
          .empty-state .empty-icon { display: none; }
        }
        .empty-icon {
          position: relative;
          width: 48px; height: 48px; margin: 0 auto var(--sp-3);
          display: flex; align-items: center; justify-content: center;
          background: var(--eyebrow-bg); color: var(--field-label);
          border: 1px solid var(--glass-border); border-radius: 50%;
        }
        @media (max-width: 480px) {
          .empty-icon { margin-bottom: var(--sp-3); }
        }
        .empty-title { font-weight: 700; color: var(--primary); font-size: var(--text-lg); margin-bottom: var(--sp-2); position: relative; }
        @media (max-width: 480px) {
          .empty-title { font-size: var(--text-lg); }
        }
        .empty-desc { color: var(--muted); font-size: var(--text-base); margin-bottom: var(--sp-4); position: relative; }
        @media (max-width: 480px) {
          .empty-desc { font-size: var(--text-base); margin-bottom: var(--sp-5); line-height: 1.6; }
        }
        .empty-actions { display: flex; gap: var(--sp-3); justify-content: center; flex-wrap: wrap; }
        @media (max-width: 480px) {
          .empty-actions { gap: var(--sp-2); flex-direction: column; }
          .empty-actions :global(.btn-base) { width: 100%; justify-content: center; }
        }
        .load-more-wrap { text-align: center; margin-top: var(--sp-6); }
        .load-more-error { margin-bottom: var(--sp-2); color: var(--alert); font-size: var(--text-base); }
        @media (max-width: 640px) {
          .load-more-wrap { margin-top: var(--sp-5); }
        }
      `}</style>
    </div>
  );
}
