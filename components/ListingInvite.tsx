'use client';
import Button from './ui/Button';
import { useLanguage } from '../lib/i18n';

/** Fills the empty columns beside one or two listings with the next step for someone who did not find their pet. */
export default function ListingInvite({ beside }: { beside: number }) {
  const { t } = useLanguage();
  return (
    <aside className={`invite beside-${beside}`} aria-labelledby="listing-invite-title">
      <h2 id="listing-invite-title">{t('listings_invite_title')}</h2>
      <p>{t('listings_invite_desc')}</p>
      <div className="invite-actions">
        <Button as="link" href="/report-lost" variant="primary">{t('nav_report_lost')}</Button>
        <Button as="link" href="/report-found" variant="secondary">{t('nav_report_found')}</Button>
      </div>
      <style jsx>{`
        .invite {
          display: flex; flex-direction: column; align-items: flex-start; align-self: start; min-width: 0;
          padding: var(--sp-6); background: var(--eyebrow-bg); border-radius: var(--r-md);
        }
        .beside-1 { grid-column: span 2; }
        h2 { margin: 0 0 var(--sp-2); color: var(--text-primary); font-family: var(--font-display); font-size: var(--text-xl); }
        p { max-width: 46ch; margin: 0 0 var(--sp-5); color: var(--text-secondary); font-size: var(--text-base); line-height: 1.6; }
        .invite-actions { display: flex; flex-wrap: wrap; gap: var(--sp-3); }
        @media (max-width: 900px) {
          .invite { padding: var(--sp-5); }
          .beside-1 { grid-column: auto; }
          .beside-2 { display: none; }
        }
        @media (max-width: 600px) { .invite { display: none; } }
      `}</style>
    </aside>
  );
}
