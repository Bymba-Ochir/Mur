'use client';
import Button from './ui/Button';
import { useLanguage } from '../lib/i18n';

/** The next step for someone who did not find their pet here, or (`seen`) the animal they saw. `quiet` on a page whose main button is another one. */
export default function ListingInvite({ beside, seen = false, quiet = false }: { beside: number; seen?: boolean; quiet?: boolean }) {
  const { t } = useLanguage();
  return (
    <aside className={`invite beside-${beside}${seen ? ' seen' : ''}`} aria-labelledby="listing-invite-title">
      <h2 id="listing-invite-title">{t(seen ? 'listings_seen_invite_title' : 'listings_invite_title')}</h2>
      <p>{t(seen ? 'listings_seen_invite_desc' : 'listings_invite_desc')}</p>
      <div className="invite-actions">
        {!seen && <Button as="link" href="/report-lost" variant={quiet ? 'secondary' : 'primary'}>{t('nav_report_lost')}</Button>}
        <Button as="link" href="/report-found" variant={seen ? 'primary' : 'secondary'}>{t('nav_report_found')}</Button>
      </div>
      <style jsx>{`
        .invite {
          display: flex; flex-direction: column; align-items: flex-start; align-self: start; min-width: 0;
          padding: var(--sp-6); background: var(--card); border: 1px solid var(--line); border-radius: var(--r-md);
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
        /* Always offered here: a sighting has no other place when its listing is missing. */
        .invite.seen { display: flex; }
        .seen:not(.beside-1, .beside-2) { grid-column: 1 / -1; }
        @media (max-width: 900px) { .seen.beside-2 { grid-column: 1 / -1; } }
      `}</style>
    </aside>
  );
}
