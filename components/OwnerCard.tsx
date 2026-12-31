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
        {photo && <Image src={photo} alt={name} width={144} height={144} className="owner-photo" />}
        <h3>{name}</h3>
        <p>{story[lang]}</p>
        <div className="owner-action">
          {contact ? <a href={contact.href} className="text-link text-link--icon" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            <Icon name={external ? 'externalLink' : 'message'} size={16} />{contact.label}
          </a> : <FeedbackButton />}
        </div>
      </div>
      <style jsx>{`
        .owner { padding: clamp(24px, 4vw, 56px) 0; border-top: 1px solid var(--border-subtle); scroll-margin-top: var(--nav-h); }
        h2 { margin-bottom: 20px; font-size: var(--text-2xl); }
        .owner-card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "photo name action" "photo story action"; column-gap: var(--sp-6); padding: var(--sp-5); background: var(--surface-2); border: 1px solid var(--border-subtle); border-radius: var(--r-md); }
        .owner-card :global(.owner-photo) { grid-area: photo; align-self: center; width: 144px; height: 144px; object-fit: cover; border-radius: 50%; }
        h3 { grid-area: name; align-self: end; margin: 0 0 var(--sp-1); font-family: var(--font-body); font-size: var(--text-xl); font-weight: 600; }
        p { grid-area: story; max-width: 70ch; margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.7; overflow-wrap: anywhere; text-wrap: pretty; }
        .owner-action { grid-area: action; align-self: center; }
        .owner-action :global(.btn-base) { min-height: var(--touch-target); padding-inline: var(--sp-4); background: var(--btn-soft); color: var(--field-label); }
        @media (max-width: 860px) {
          .owner-card { grid-template-columns: auto minmax(0, 1fr); grid-template-areas: "photo name" "story story" "action action"; gap: var(--sp-4); padding: var(--sp-4); }
          .owner-card :global(.owner-photo) { width: 96px; height: 96px; }
          h3 { align-self: center; margin: 0; }
          .owner-action :global(.btn-base) { width: 100%; }
        }
      `}</style>
    </section>
  );
}
