'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useLanguage } from '../lib/i18n';
import { areaName } from '../lib/areaNames';
import { fetchLatestPet, type LatestPet } from '../lib/petService';
import { relativeTime } from '../lib/relativeTime';
import { SIGHTING_FORM_HASH } from '../lib/sightingPresentation';
import PetIcon from './PetIcon';
import PetImageGallery from './PetImageGallery';
import { BrandMark } from './ui/BrandLogo';
import Icon from './ui/icons';

/**
 * The newest open listing. While it loads the box keeps its size and shows the photo the server sent; the made-up
 * example is shown only when there is no listing or the request fails.
 */
export default function HomePreview({ firstPhoto }: { firstPhoto?: ReactNode }) {
  const { t, lang } = useLanguage();
  const [pet, setPet] = useState<LatestPet | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    fetchLatestPet().then(
      latest => { if (active) setPet(latest); },
      () => { if (active) setPet(null); },
    );
    return () => { active = false; };
  }, []);

  const typeLabel = !pet ? '' : pet.type === 'Нохой' ? t('type_dog') : pet.type === 'Муур' ? t('type_cat') : t('type_other');
  const name = pet ? pet.name || typeLabel : '';
  const href = pet ? `/pets/${encodeURIComponent(pet.id)}` : '';

  return (
    <div className="hero-preview" aria-busy={pet === undefined}>
      {pet === undefined ? <>
        <div className="preview-media skel-row">{firstPhoto}</div>
        <div className="preview-details" />
      </> : pet ? <>
        <div className="preview-media">
          {pet.photoURL
            ? <PetImageGallery href={href} linkLabel={`${t('listings_card_detail')}: ${name}`} images={[pet.photoURL]} alt={`${typeLabel}, ${pet.color}`} />
            : <span className="preview-placeholder" aria-hidden="true"><PetIcon type={pet.type} size={72} /></span>}
          <span className={`preview-status ${pet.status}`}>{t(pet.status === 'lost' ? 'nav_lost' : 'nav_found')} · {typeLabel}</span>
        </div>
        <div className="preview-details">
          <p className="preview-latest"><strong>{t('hero_latest_label')}</strong><span>{relativeTime(pet.createdAt, lang)}</span></p>
          <div className="preview-main">
            <p className="preview-title"><Link href={href} prefetch={false}><span>{name}</span></Link></p>
            {pet.color && <p className="preview-look">{pet.color}</p>}
          </div>
          <p className="preview-location"><Icon name="pin" size={16} />{areaName(pet.district, lang)}</p>
          <div className="preview-actions">
            {pet.status === 'lost' && <Link href={href + SIGHTING_FORM_HASH} prefetch={false} className="preview-seen" aria-label={`${t('sightings_title')}: ${name}`}><Icon name="eye" size={18} />{t('sightings_title')}</Link>}
            <Link href={href} prefetch={false} aria-label={`${t('listings_card_detail')}: ${name}`}>{t('hero_latest_open')}<Icon name="arrowRight" size={16} /></Link>
          </div>
        </div>
      </> : <>
        <div className="preview-media">
          <svg viewBox="0 0 480 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path className="map-green" d="M0 0h136L82 87 0 75Zm353 151 127-36v125H324Z" />
            <path className="map-water" d="M-24 208c98 32 144-55 235-43s133 15 210-18l80-38" />
            <g className="map-streets">
              <path d="m-24 115 128-18 95 17 141-61 167-6M-24 149l136-18 94 20 158-68 144-6M18 257l107-95L216-16M91 248l71-75 86-189M249 254l33-95 80-179M327 254l24-87 92-188M81 43l90 18 90-17M213 115l74 23 126 37 91-31M246 222l97-28 104 10 61-28" />
            </g>
            <path className="map-route" d="M120 156l54-67 85 19 101 31" />
          </svg>
          <span className="preview-label">{t('hero_preview_label')}</span>
          <span className="map-pin" aria-hidden="true"><BrandMark size={32} /></span>
          {['09:00', '18:30'].map(time => (
            <span key={time} className="map-sighting">{t('hero_preview_sighting').replace('{time}', time)}</span>
          ))}
        </div>
        <div className="preview-details">
          <div className="preview-main">
            <p className="preview-title">{t('type_dog')}</p>
            <p className="preview-breed">{t('hero_preview_breed')}</p>
          </div>
          <p className="preview-location"><Icon name="pin" size={16} />{t('hero_preview_location')}</p>
        </div>
      </>}

      <style jsx>{`
        .hero-preview {
          min-width: 0;
          overflow: hidden;
          border: 1px solid var(--border-subtle);
          border-radius: var(--r-lg);
          background: var(--surface-2);
        }
        .preview-media {
          position: relative;
          height: clamp(200px, 22vw, 300px);
          overflow: hidden;
          background: var(--surface-3);
        }
        .preview-media > :global(img) { object-fit: cover; }
        .preview-media > svg { display: block; width: 100%; height: 100%; }
        .map-green { fill: color-mix(in srgb, #6a946c 21%, var(--surface-3)); }
        .map-water { fill: none; stroke: color-mix(in srgb, #60a1c3 24%, var(--surface-3)); stroke-width: 22; }
        .map-streets { fill: none; stroke: var(--surface-2); stroke-width: 5; }
        .map-route {
          fill: none;
          stroke: var(--home-link);
          stroke-width: 3;
          stroke-dasharray: 2 7;
          stroke-linecap: round;
        }
        .preview-label {
          position: absolute;
          z-index: 3;
          top: 12px;
          left: 12px;
          padding: 4px 12px;
          border-radius: var(--r-sm);
          background: var(--home-action);
          color: #fff;
          font-size: var(--text-base);
          font-weight: 600;
        }
        .preview-status {
          position: absolute; z-index: 3; bottom: 12px; left: 12px; display: inline-flex; align-items: center; gap: var(--sp-2);
          padding: var(--sp-1) var(--sp-3); border: 1px solid var(--border-subtle); border-radius: var(--r-sm);
          background: var(--surface-2); color: var(--text-primary); font-size: var(--text-base); font-weight: 600;
        }
        .preview-status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--found-deep); }
        .preview-status.lost::before { background: var(--alert); }
        .map-sighting {
          position: absolute;
          top: 65%;
          left: 25%;
          transform: translate(-50%, -5px);
          display: grid;
          justify-items: center;
          gap: 4px;
          color: var(--text-primary);
          font-size: var(--text-xs);
          font-weight: 600;
          white-space: nowrap;
        }
        .map-sighting::before {
          content: '';
          width: 10px;
          height: 10px;
          border: 2px solid var(--surface-2);
          border-radius: 50%;
          background: #c55d19;
        }
        .map-sighting::after {
          content: '';
          position: absolute;
          inset: 10px -6px -2px;
          z-index: -1;
          border-radius: var(--r-sm);
          background: var(--surface-2);
        }
        .map-sighting:last-child { top: 58%; left: 75%; }
        .map-pin {
          position: absolute;
          bottom: 55%;
          left: 54%;
          display: grid;
          place-items: center;
          width: 48px;
          height: 48px;
          transform: translateX(-50%);
          border: 2px solid var(--home-link);
          border-radius: 50%;
          background: var(--surface-2);
          box-shadow: var(--shadow-sm);
        }
        .map-pin::after {
          position: absolute;
          top: calc(100% - 1px);
          content: '';
          border: 6px solid transparent;
          border-top: 8px solid var(--home-link);
        }
        .preview-placeholder { display: grid; place-items: center; height: 100%; color: var(--home-link); }
        .preview-details {
          display: grid;
          align-content: center;
          gap: 8px;
          min-height: 228px;
          padding: 16px 20px;
        }
        .preview-main { min-width: 0; }
        .preview-title, .preview-breed { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .preview-title { font-size: var(--text-xl); font-weight: 700; line-height: 1.4; }
        .preview-latest { display: flex; flex-wrap: wrap; gap: 0 var(--sp-1); color: var(--text-secondary); font-size: var(--text-xs); }
        .preview-latest strong { color: var(--home-link); font-weight: 600; }
        .preview-latest span::before { content: '· '; }
        .preview-look {
          display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
          color: var(--text-secondary); font-size: var(--text-base); line-height: 1.5;
        }
        .preview-title :global(a) { display: inline-flex; align-items: center; max-width: 100%; color: inherit; }
        .preview-title :global(a span) { overflow: hidden; text-overflow: ellipsis; }
        .preview-title :global(a:hover) { color: var(--home-link); }
        .preview-title :global(a:focus-visible) { outline: 2px solid var(--home-link); outline-offset: -2px; }
        .preview-breed, .preview-location { font-size: var(--text-base); color: var(--text-secondary); }
        .preview-location { display: flex; align-items: center; gap: 8px; }
        .preview-location :global(svg) { flex: none; color: var(--home-link); }
        .preview-actions { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: var(--sp-2); }
        .preview-actions :global(a) {
          display: inline-flex; align-items: center; justify-content: center; gap: var(--sp-2); min-height: var(--touch-target);
          padding: var(--sp-1) var(--sp-2); border: 1px solid var(--field-border); border-radius: var(--r-md);
          background: var(--surface-2); color: var(--text-primary); font-size: var(--text-base); font-weight: 600;
        }
        .preview-actions :global(a:hover) { background: var(--surface-3); }
        .preview-actions :global(a:focus-visible) { outline: 2px solid var(--home-link); outline-offset: 2px; }
        .preview-actions :global(svg) { flex: none; }
        @media (max-width: 380px) { .preview-actions :global(a:last-child svg) { display: none; } }
        @media (max-width: 860px) { .hero-preview { width: 100%; } }
        @media (max-width: 480px) { .preview-details { min-height: 220px; padding: 12px 16px; } }
      `}</style>
    </div>
  );
}
