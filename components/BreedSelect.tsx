'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { getBreedLabel, getPetBreeds } from '../lib/petBreeds';
import type { PetType } from '../lib/types';

export default function BreedSelect({
  id,
  name = 'breed',
  type,
  value,
  onChange,
  className,
}: {
  id: string;
  name?: string;
  type: PetType;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { lang, t } = useLanguage();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const breeds = getPetBreeds(type);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return breeds;
    return breeds.filter((breed) =>
      breed.mn.toLocaleLowerCase().includes(normalized) ||
      breed.en.toLocaleLowerCase().includes(normalized)
    );
  }, [breeds, query]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    popoverRef.current?.scrollIntoView?.({ block: 'nearest' });
    // On a phone the keyboard would cover the list, so let the person open it.
    if (window.matchMedia?.('(pointer: coarse)').matches) popoverRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    else searchRef.current?.focus({ preventScroll: true });
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open]);

  function close() {
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  }

  function choose(nextValue: string) {
    onChange(nextValue);
    close();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!open) {
      if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); }
      return;
    }
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    const options = Array.from(popoverRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    if (event.key === 'Enter' && event.target === searchRef.current) {
      // Enter must not send the form while the person is still searching.
      event.preventDefault();
      if (query.trim() && filtered.length) choose(filtered[0].value);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = options.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) searchRef.current?.focus();
    else options[Math.min(next, options.length - 1)]?.focus();
  }

  return (
    <div className="breed-select" ref={rootRef} onKeyDown={handleKeyDown} onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setQuery(''); }
    }}>
      <input type="hidden" name={name} value={value} />
      <button
        id={id}
        ref={triggerRef}
        type="button"
        className={`breed-trigger${className ? ` ${className}` : ''}`}
        onClick={() => { setOpen((current) => !current); setQuery(''); }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-listbox` : undefined}
      >
        <span className={value ? '' : 'placeholder'}>{value ? getBreedLabel(value, lang) : t('breed_choose')}</span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'chevron open' : 'chevron'} />
      </button>

      {open && (
        <div className="breed-popover" ref={popoverRef}>
          <div className="search-wrap">
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('breed_search')}
              aria-label={t('breed_search')}
            />
          </div>
          <div id={`${id}-listbox`} className="breed-list" role="listbox" aria-label={t('breed_label')}>
            <button type="button" role="option" aria-selected={!value} className="breed-option" onClick={() => choose('')}>
              <span>{t('breed_choose')}</span>
              {!value && <Check size={16} aria-hidden="true" />}
            </button>
            {filtered.map((breed) => (
              <button
                type="button"
                role="option"
                aria-selected={value === breed.value}
                className="breed-option"
                key={breed.value}
                onClick={() => choose(breed.value)}
              >
                <span>{breed[lang]}</span>
                {value === breed.value && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
            {filtered.length === 0 && <p className="empty">{t('breed_no_results')}</p>}
          </div>
        </div>
      )}

      <style jsx>{`
        .breed-select { position: relative; width: 100%; z-index: ${open ? 35 : 1}; }
        .breed-trigger {
          width: 100%; min-height: var(--touch-target); padding: var(--sp-2) var(--sp-3);
          display: flex; align-items: center; justify-content: space-between; gap: 12px;
          color: var(--ink); background: var(--card); border: 1px solid var(--field-border);
          border-radius: var(--r-sm); font: inherit; font-size: var(--text-lg); text-align: left;
          cursor: pointer; transition: border-color .15s ease, box-shadow .15s ease;
        }
        .breed-trigger:hover { border-color: var(--muted); }
        .breed-trigger:focus-visible, .breed-trigger[aria-expanded='true'] {
          outline: none; border-color: var(--border-focus);
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 18%, transparent);
        }
        .placeholder { color: var(--muted); }
        :global(.chevron) { flex: 0 0 auto; color: var(--muted); transition: transform .18s ease; }
        :global(.chevron.open) { transform: rotate(180deg); }
        .breed-popover {
          position: absolute; top: calc(100% + 6px); left: 0; right: 0; scroll-margin-block: 80px;
          padding: 6px; background: var(--surface-2); border: 1px solid var(--border-strong);
          border-radius: var(--r-md); box-shadow: var(--shadow-lg); overflow: hidden;
          animation: popover-in .16s var(--ease-out);
        }
        @keyframes popover-in { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
        .search-wrap {
          min-height: 42px; padding: 0 var(--sp-3); display: flex; align-items: center; gap: var(--sp-2);
          color: var(--muted); background: var(--surface-3); border: 1px solid var(--border-subtle);
          border-radius: var(--r-sm);
        }
        .search-wrap input {
          min-width: 0; width: 100%; min-height: 40px; padding: 0; margin: 0;
          color: var(--ink); background: transparent; border: 0; border-radius: 0;
          box-shadow: none; outline: none; font: inherit; font-size: var(--text-lg);
        }
        .breed-list { max-height: min(270px, 42vh); overflow-y: auto; padding: 6px 2px 1px; overscroll-behavior: contain; }
        .breed-option {
          width: 100%; min-height: var(--touch-target); padding: var(--sp-2) var(--sp-3); display: flex;
          align-items: center; justify-content: space-between; gap: var(--sp-3); color: var(--text-secondary);
          background: transparent; border: 0; border-radius: var(--r-sm); font: inherit;
          font-size: var(--text-base); font-weight: 400; text-align: left; cursor: pointer;
        }
        .breed-option:hover, .breed-option:focus-visible { color: var(--ink); background: var(--surface-3); outline: none; }
        .breed-option[aria-selected='true'] { color: var(--field-label); font-weight: 600; }
        .empty { padding: 18px 12px; color: var(--muted); font-size: var(--text-xs); text-align: center; }
        @media (max-width: 480px) {
          .breed-option { min-height: 44px; font-size: var(--text-base); }
        }
      `}</style>
    </div>
  );
}
