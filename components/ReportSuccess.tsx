'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { fetchPetById } from '../lib/petService';
import type { Pet, PetStatus } from '../lib/types';
import AccountAlerts from './AccountAlerts';
import NotifySubscribe from './NotifySubscribe';
import ShareButtons from './ShareButtons';
import ListingPoster from './poster/ListingPoster';
import Button from './ui/Button';
import Icon from './ui/icons';
import Notice from './ui/Notice';

/** Shown after publishing: what to do next, in order. */
export default function ReportSuccess({ petId, status, onAddAnother }: { petId: string; status: PetStatus; onAddAnother: () => void }) {
  const { t, lang } = useLanguage();
  const heading = useRef<HTMLHeadingElement>(null);
  const [pet, setPet] = useState<Pet | null>(null);
  const lost = status === 'lost';
  const petPath = `/pets/${petId}`;
  const petUrl = typeof window !== 'undefined' ? new URL(petPath, window.location.origin).href : '';

  // The publish button the person just pressed is gone, so start them at the top of the result.
  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    let active = true;
    // Only the poster and the district alert need the saved listing; sharing works without it.
    fetchPetById(petId).then(saved => { if (active) setPet(saved); }).catch(() => undefined);
    return () => { active = false; };
  }, [petId]);

  return (
    <section className="success-box" aria-labelledby="report-success-title">
      <header>
        <span className="success-icon" aria-hidden="true"><Icon name="check" size={24} /></span>
        <h2 id="report-success-title" ref={heading} tabIndex={-1}>{t('report_published')}</h2>
        <p>{t('success_msg')}</p>
      </header>
      <ol className="next-steps">
        <li>
          <h3>{t('success_share_title')}</h3>
          <p>{t('success_share_text')}</p>
          <ShareButtons url={petUrl} title={t(lost ? 'report_lost_eyebrow' : 'report_found_eyebrow')} />
        </li>
        <li>
          <h3>{t('success_poster_title')}</h3>
          <p>{t(lost ? 'success_poster_text_lost' : 'success_poster_text_found')}</p>
          {pet
            ? <ListingPoster pet={pet} english={lang === 'en'} />
            : <p className="poster-later">{t('success_poster_later')}</p>}
        </li>
        <li>
          <h3>{t('success_alerts_title')}</h3>
          <p>{t(lost ? 'success_alerts_text_lost' : 'success_alerts_text_found')} <Link href="/notifications">{t('success_alerts_link')}</Link></p>
          <AccountAlerts action={lost ? 'alerts_action_lost' : 'alerts_action_found'} />
          {pet?.district && <NotifySubscribe district={pet.district} />}
        </li>
      </ol>
      {lost && <Notice icon="shield">{t('pay_warning')}</Notice>}
      <div className="success-actions">
        <Button as="link" href={petPath} variant="primary" className="view-post">{t('report_view_post')}<Icon name="arrowRight" size={16} /></Button>
        <Button variant="secondary" onClick={onAddAnother} className="add-another">{t('add_another')}</Button>
      </div>
      <style jsx>{`
        .success-box { max-width: 40rem; margin-inline: auto; padding: var(--sp-6); color: var(--text-primary); background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-lg); }
        header { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: var(--sp-3); align-items: center; }
        .success-icon { display: grid; place-items: center; width: 44px; height: 44px; color: var(--success); background: var(--success-bg); border-radius: 50%; }
        h2 { margin: 0; font-family: var(--font-heading); font-size: var(--text-xl); scroll-margin-top: calc(var(--nav-h) + 40px); }
        h2:focus { outline: none; }
        p { margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.5; }
        header p { grid-column: 1 / -1; margin-top: var(--sp-3); }
        .next-steps { display: grid; margin: var(--sp-4) 0 0; padding: 0; list-style: none; counter-reset: next; }
        .next-steps li { position: relative; min-width: 0; padding: var(--sp-4) 0 var(--sp-4) 44px; border-top: 1px solid var(--border-subtle); counter-increment: next; }
        .next-steps li::before { content: counter(next); position: absolute; top: var(--sp-4); left: 0; display: grid; place-items: center; width: 28px; height: 28px; color: var(--field-label); background: color-mix(in srgb, var(--field-label) 12%, var(--surface-2)); border-radius: 50%; font-size: var(--text-base); font-weight: 700; }
        h3 { margin: 2px 0 var(--sp-1); font-family: var(--font-body); font-size: var(--text-base); font-weight: 700; line-height: 1.5; }
        li p { margin-bottom: var(--sp-3); }
        li :global(a:not(.share-btn)) { color: var(--field-label); font-weight: 600; }
        li:nth-child(2) { padding-bottom: 0; }
        li:nth-child(2) > p { margin-bottom: 0; }
        li:nth-child(2) > .poster-later { margin-block: var(--sp-3) var(--sp-4); }
        .next-steps :global(.share-btn), .next-steps :global(.btn-base), .next-steps :global(.notify-btn) {
          padding: var(--sp-2) var(--sp-3); border: 1px solid transparent; border-radius: var(--r-sm);
          background: var(--btn-soft); color: var(--field-label); font-size: var(--text-base); font-weight: 600;
        }
        .next-steps :global(.share-btn:hover), .next-steps :global(.btn-base:hover), .next-steps :global(.notify-btn:hover) { background: var(--btn-soft-hover); color: var(--field-label); transform: none; box-shadow: none; filter: none; }
        .next-steps :global(.share-btn.fb) { border-color: transparent; background: var(--primary-dark); color: #fff; }
        .next-steps :global(.share-btn.fb:hover) { background: var(--primary-dark); color: #fff; filter: brightness(1.08); }
        .next-steps :global(.account-alerts + .notify-box) { margin-top: var(--sp-2); }
        .success-actions { display: flex; flex-wrap: wrap; gap: var(--sp-2); padding-top: var(--sp-4); border-top: 1px solid var(--border-subtle); }
        @media (max-width: 640px) {
          .success-box { padding: var(--sp-4); }
          .next-steps li { padding-left: 0; }
          .next-steps li > h3 { padding-left: 40px; min-height: 28px; }
          .next-steps :global(.btn-base), .success-actions :global(.btn-base) { width: 100%; }
        }
      `}</style>
    </section>
  );
}
