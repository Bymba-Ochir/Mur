'use client';
import { formatPetAge } from '../lib/petAge';
import type { HTMLAttributes, ReactNode } from 'react';
import ListingCardLink from './ListingCardLink';
import PetIcon from './PetIcon';
import { relativeTime } from '../lib/relativeTime';
import { maskPhone, formatPhone } from '../lib/utils';
import type { PetType } from '../lib/types';
import Icon from './ui/icons';

/**
 * Үрчлүүлэх карт — AdoptionCard (жагсаалт) болон AdoptionPreviewCard (форм preview)
 * хоёуланд ашиглана.
 */
export interface AdoptionCardViewProps extends HTMLAttributes<HTMLDivElement> {
  badgeLabel: string;
  name: string;
  type: PetType;
  typeLabel?: string;
  age: string;
  gender: string;
  genderLabel?: string;
  breed: string;
  district: string;
  phone: string;
  imageNode?: ReactNode;
  createdAt?: string;
  revealed?: boolean;
  onRevealPhone?: () => void;
  interactive?: boolean;
  showPhoneLabel?: string;
  callPhoneLabel?: string;
  detailHref?: string;
  detailLabel?: string;
  language?: 'mn' | 'en';
}

export default function AdoptionCardView({
  badgeLabel, name, type, typeLabel, age, gender, genderLabel, breed, district, phone,
  imageNode, createdAt, revealed = true, onRevealPhone, interactive = true,
  showPhoneLabel = 'Дугаар харах', callPhoneLabel = 'Утсаар холбогдох', detailHref,
  detailLabel = 'Дэлгэрэнгүй', language = 'mn',
  ...containerProps
}: AdoptionCardViewProps) {
  const showMasked = !!phone && !revealed && !!onRevealPhone;
  const staticClass = interactive ? '' : ' static';

  return (
    <div className={`pet-card${staticClass}${interactive && detailHref ? ' listing-card--linked' : ''}`} {...containerProps}>
      <div className="thumb">
        <span className="badge">{badgeLabel}</span>
        {imageNode ?? (
          <span className="emoji" aria-hidden="true"><PetIcon type={type} size={56} /></span>
        )}
      </div>
      <div className="info">
        <h3><ListingCardLink href={interactive ? detailHref : undefined} label={detailLabel}>{name || typeLabel || type}</ListingCardLink></h3>
        <p>{typeLabel || type}{breed ? `, ${breed}` : ''}</p>
        {age && <p>{formatPetAge(age, language)}{gender && gender !== 'Тодорхойгүй' ? ` · ${genderLabel || gender}` : ''}</p>}
        <p className="place"><Icon name="pin" size={14} aria-hidden="true" /> {district}</p>
        {createdAt && <p className="time"><Icon name="calendar" size={14} aria-hidden="true" /> {relativeTime(createdAt, language)}</p>}
        {phone && <div className="card-actions">
        {showMasked ? (
          <button
            type="button"
            className="phone reveal-btn"
            onClick={(e) => { e.stopPropagation(); onRevealPhone!(); }}
            aria-label={showPhoneLabel}
          >
            <Icon name="phone" size={14} aria-hidden="true" /> {maskPhone(phone)} · {showPhoneLabel}
          </button>
        ) : phone ? (
          <a
            className="phone"
            href={`tel:${phone}`}
            onClick={(e) => e.stopPropagation()}
            aria-label={`${callPhoneLabel}: ${formatPhone(phone)}`}
          >
            <Icon name="phone" size={14} aria-hidden="true" /> {formatPhone(phone)}
          </a>
        ) : null}
        </div>}
      </div>

      <style jsx>{`
        .pet-card {
          background: var(--card); border: 1px solid var(--line);border-radius:var(--r-lg);
          overflow: hidden; cursor: pointer;transition:border-color var(--dur-fast);
          display: flex; flex-direction: column; height: 100%;
        }
        @media (max-width: 640px) { .pet-card { border-radius: var(--r-md); } }
        @media (min-width: 1025px) { .pet-card { border-radius: var(--r-lg); } }
        @media (hover: hover) and (pointer: fine) { .pet-card:not(.static):hover { box-shadow: var(--shadow-lift); transform: translateY(-4px); border-color: var(--primary-light); } .pet-card:not(.static):hover .thumb :global(img) { transform: scale(1.045); } }
        .pet-card:focus-within {border-color:var(--primary-light)}
        .pet-card.static { cursor: default; }
        .pet-card.static:hover { transform: none; box-shadow: var(--shadow-sm); border-color: var(--line); }
        .thumb {
          height: 152px; background: var(--thumb-bg); position: relative;
          display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
        }
        @media (min-width: 1025px) { .thumb { height: 200px; } }
        @media (max-width: 640px) { .thumb { height: 180px; } }
        @media (max-width: 400px) { .thumb { height: 160px; } }
        .thumb::after {
          content: ''; position: absolute; bottom: 0; left: 0; right: 0; height: 50%;
          background: linear-gradient(to top, rgba(0,0,0,0.45) 0%, transparent 100%);
          pointer-events: none; z-index: 1;
        }
        .thumb :global(img) { transition: transform 0.4s cubic-bezier(.16,1,.3,1); object-fit: cover; width: 100%; height: 100%; }
        .emoji {
          color: var(--field-label); display: flex; align-items: center; justify-content: center;
          width: 80px; height: 80px;
          background: var(--glass-bg); border: 1px solid var(--glass-border);
          border-radius: 50%; box-shadow: var(--shadow-sm);
        }
        @media (min-width: 1025px) { .emoji { width: 96px; height: 96px; } }
        .badge {
          position: absolute; bottom: 10px; left: 10px; z-index: 2; font-size:var(--text-xs);
          padding: var(--sp-1) var(--sp-2); border-radius: var(--r-sm); font-weight: 600;
          backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
          background: var(--surface-2); color: var(--text-primary);
          border: 1px solid var(--border-subtle);
          box-shadow: var(--shadow-xs);
        }
        @media (max-width: 480px) { .badge { font-size:var(--text-xs); padding: var(--sp-1) var(--sp-3); bottom: 12px; left: 12px; } }
        @media (min-width: 1025px) { .badge { font-size:var(--text-xs); padding: var(--sp-1) var(--sp-3); bottom: 14px; left: 14px; } }
        .badge { display: inline-flex; align-items: center; gap: var(--sp-2); }
        .badge::before { content: ''; width: 6px; height: 6px; background: var(--accent); border-radius: 50%; }
        .info { padding: var(--sp-3) var(--sp-4); flex: 1; display: flex; flex-direction: column; gap: var(--sp-1); }
        @media (max-width: 480px) { .info { padding: var(--sp-3); } }
        @media (min-width: 1025px) { .info { padding: var(--sp-4); gap: var(--sp-1); } }
        h3 { font-family: var(--font-display); font-size: var(--text-lg); font-weight: 700; margin-bottom: var(--sp-1); color: var(--text-primary); line-height: var(--lh-tight); }
        @media (max-width: 480px) { h3 { font-size: var(--text-base); } }
        @media (min-width: 1025px) { h3 { font-size: var(--text-xl); margin-bottom: var(--sp-1); } }
        p { font-size: var(--text-xs); color: var(--muted); margin: var(--sp-1) 0; line-height: 1.4; }
        .place,.time { display:flex; align-items:center; gap:var(--sp-2); }
        .place :global(svg),.time :global(svg) { flex:0 0 auto; }
        @media (max-width: 480px) { p { font-size: var(--text-xs); margin: var(--sp-1) 0; } }
        @media (min-width: 1025px) { p { font-size: var(--text-base); margin: var(--sp-1) 0; line-height: 1.5; } }
        .card-actions { display: flex; align-items: center; gap: var(--sp-2); margin-top: auto; padding-top: var(--sp-3); flex-wrap: wrap; }
        .phone {
          display: inline-flex; align-items: center; gap: var(--sp-1); margin-top: 0; font-size: var(--text-xs);
          color: var(--field-label); font-weight: 600; text-decoration: none; min-height: var(--touch-target);
          background: var(--eyebrow-bg); padding: var(--sp-1) var(--sp-3); border-radius: var(--r-pill);
          transition: background 0.15s ease, color 0.15s ease;
        }
        .phone:hover { background: var(--primary); color: var(--text-on-accent); }
        @media (max-width: 480px) { .phone { margin-top: var(--sp-2); font-size: var(--text-base); } }
        @media (min-width: 1025px) { .phone { margin-top: var(--sp-3); font-size: var(--text-base); } }
        .reveal-btn { border: none; cursor: pointer; font-family: inherit; text-align: left; }
        .reveal-btn:focus-visible, .phone:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }
      `}</style>
    </div>
  );
}
