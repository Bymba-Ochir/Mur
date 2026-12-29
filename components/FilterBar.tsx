'use client';
import { useId, useState, type ReactNode, type Ref } from 'react';
import Button from './ui/Button';
import Icon from './ui/icons';
import { useLanguage } from '../lib/i18n';

interface FilterBarProps {
  title: string;
  search: { id: string; label: string; placeholder: string; value: string; onChange: (value: string) => void };
  inputRef: Ref<HTMLInputElement>;
  /** How many of the choices below the search are set; a phone shows it on the button that hides them. */
  chosen: number;
  /** FilterSelect fields. */
  children: ReactNode;
  /** Buttons that stand after the fields. */
  actions?: ReactNode;
}

/** The search and filters of every list: one row on a computer, the search and one button on a phone. */
export default function FilterBar({ title, search, inputRef, chosen, children, actions }: FilterBarProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="filters-panel" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">{title}</h2>
      <div className="filter-bar">
        <label className="filter-field filter-field--search" htmlFor={search.id}>
          <span className="filter-label">{search.label}</span>
          <span className="search-control">
            <Icon name="search" size={18} aria-hidden="true" />
            <input ref={inputRef} id={search.id} type="search" placeholder={search.placeholder} value={search.value} onChange={(event) => search.onChange(event.target.value)} />
          </span>
        </label>
        <Button variant="secondary" className="filter-toggle" aria-expanded={open} aria-controls={`${id}-fields`} onClick={() => setOpen(!open)}>
          {t('listings_filters_toggle')}{chosen > 0 && ` (${chosen})`}
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </Button>
        <div id={`${id}-fields`} className={`filter-fields${open ? ' open' : ''}`}>{children}</div>
        {actions && <div className="filter-buttons">{actions}</div>}
      </div>
    </section>
  );
}

export function FilterSelect({ id, label, value, onChange, children }: { id: string; label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="filter-field" htmlFor={id}>
      <span className="filter-label">{label}</span>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>{children}</select>
    </label>
  );
}

/** The heading over a list, with the number of results and a way to clear the filters. */
export function ResultsHeading({ title, id, count, onReset }: { title: string; id?: string; count: string; onReset?: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="results-heading">
      <h2 id={id}>{title}</h2>
      {onReset && <Button variant="ghost" className="reset-filters" onClick={onReset}>{t('listings_clear_filters')}</Button>}
      <p role="status">{count}</p>
    </div>
  );
}
