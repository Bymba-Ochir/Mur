'use client';
import Image from 'next/image';
import { useLanguage } from '../lib/i18n';
import { OWNER, type Owner } from '../lib/owner';
import FeedbackButton from './FeedbackButton';
import Icon from './ui/icons';

/** Who runs Mur and how to reach them. People do not hand details to a site with nobody behind it. */
export default function OwnerCard({ owner = OWNER }: { owner?: Owner | null }) {
  const { lang, t } = useLanguage();
  if (!owner) return null;
  const { name, story, contact, photo } = owner;
  const external = contact?.href.startsWith('https://');

  return (
    <section id="about" className="owner" aria-labelledby="owner-heading">
      <h2 id="owner-heading">{t('owner_title')}</h2>
      <div className="owner-card">
        {photo && <Image src={photo} alt={name} width={96} height={96} className="owner-photo" />}
        <div className="owner-text">
          <h3>{name}</h3>
          <p>{story[lang]}</p>
          {contact ? <a href={contact.href} className="text-link text-link--icon" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            <Icon name={external ? 'externalLink' : 'message'} size={16} />{contact.label}
          </a> : <div className="owner-feedback"><FeedbackButton /></div>}
        </div>
      </div>
      <style jsx>{`
        .owner { padding: clamp(24px, 4vw, 56px) 0; border-top: 1px solid var(--border-subtle); scroll-margin-top: var(--nav-h); }
        h2 { margin-bottom: 20px; font-size: var(--text-2xl); }
        .owner-card { display: flex; align-items: flex-start; gap: var(--sp-4); max-width: 44rem; padding: var(--sp-4); background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-md); }
        .owner-card :global(.owner-photo) { flex: none; width: 96px; height: 96px; object-fit: cover; border-radius: var(--r-sm); }
        .owner-text { min-width: 0; }
        h3 { margin: 0 0 var(--sp-1); font-family: var(--font-body); font-size: var(--text-lg); font-weight: 600; }
        p { margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.7; overflow-wrap: anywhere; }
        .owner-feedback { margin-top: var(--sp-2); }
        .owner-feedback :global(.btn-base) { min-height: var(--touch-target); padding-inline: var(--sp-3); background: var(--btn-soft); color: var(--field-label); }
        @media (max-width: 480px) { .owner-card { flex-direction: column; } }
      `}</style>
    </section>
  );
}
