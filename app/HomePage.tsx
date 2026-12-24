'use client';
import Link from 'next/link';
import { useLanguage } from '../lib/i18n';
import { BrandMark } from '../components/ui/BrandLogo';
import Button from '../components/ui/Button';
import Icon from '../components/ui/icons';

const services = [
  { href: '/adoptions', icon: 'heart', title: 'services_adopt', description: 'services_adopt_desc' },
  { href: '/sitting', icon: 'paw', title: 'services_sitting', description: 'services_sitting_desc' },
  { href: '/clinics', icon: 'cross', title: 'services_clinics', description: 'services_clinics_desc' },
  { href: '/assistant', icon: 'bot', title: 'services_assistant', description: 'services_assistant_desc' },
] as const;

export default function Home() {
  const { t } = useLanguage();

  return (
    <div className="home page-shell">
      <section className="hero" aria-labelledby="home-heading">
        <div className="hero-content">
          <p className="hero-kicker">
            <Icon name="pin" size={16} />
            {t('hero_eyebrow')}
          </p>
          <h1 id="home-heading" className="hero-title">
            {t('hero_title_1')} {t('hero_title_accent')} {t('hero_title_2')}
          </h1>
          <p className="hero-desc">{t('hero_desc')}</p>
          <nav className="hero-actions" aria-label={t('hero_actions_label')}>
            <Button as="link" href="/report-lost" variant="primary">
              <Icon name="pin" size={22} /><span><strong>{t('hero_action_lost')}</strong><small>{t('hero_action_lost_hint')}</small></span>
            </Button>
            <Button as="link" href="/report-found" variant="secondary">
              <Icon name="paw" size={22} /><span><strong>{t('hero_action_found')}</strong><small>{t('hero_action_found_hint')}</small></span>
            </Button>
            <Button as="link" href="/listings?status=lost&seen=1" variant="secondary">
              <Icon name="eye" size={22} /><span><strong>{t('hero_action_seen')}</strong><small>{t('hero_action_seen_hint')}</small></span>
            </Button>
          </nav>
          <div className="guide-row">
            <Link href="/listings">{t('hero_all_listings')}</Link>
            <button type="button" className="how-guide" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event('mur:open-onboarding'))}>
              {t('how_open_guide')}
            </button>
          </div>
        </div>

        <div className="hero-preview">
          <div className="preview-map">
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
            <div>
              <p className="preview-title">{t('type_dog')}</p>
              <p className="preview-breed">{t('hero_preview_breed')}</p>
            </div>
            <p className="preview-location">
              <Icon name="pin" size={16} />{t('hero_preview_location')}
            </p>
          </div>
        </div>
      </section>

      <section className="home-faq" aria-labelledby="home-faq-heading">
        <h2 id="home-faq-heading">{t('home_faq_title')}</h2>
        {([
          { question: 'home_faq_lost_question', answer: 'home_faq_lost_answer', link: 'home_faq_lost_link', href: '/report-lost' },
          { question: 'home_faq_found_question', answer: 'home_faq_found_answer', link: 'home_faq_found_link', href: '/report-found' },
          { question: 'home_faq_seen_question', answer: 'home_faq_seen_answer', link: 'home_faq_seen_link', href: '/listings' },
        ] as const).map(({ question, answer, link, href }) => (
          <details key={question}>
            <summary>{t(question)}</summary>
            <p>{t(answer)} <Link href={href}>{t(link)}</Link></p>
          </details>
        ))}
      </section>

      <section className="services" aria-labelledby="services-heading">
        <h2 id="services-heading" className="services-title">{t('services_subtitle')}</h2>

        <div className="services-grid">
          {services.map(({ href, icon, title, description }) => (
            <Link key={href} href={href} className="service-card">
              <div className="service-heading">
                <Icon name={icon} size={18} />
                <h3>{t(title)}</h3>
                <Icon name="arrowRight" size={16} />
              </div>
              <p className="service-desc">{t(description)}</p>
            </Link>
          ))}
        </div>
      </section>

      <style jsx>{`
        .home {
          --home-action: #4a3de0;
          --home-action-hover: #3c32bd;
          --home-link: var(--home-action);
        }
        :global([data-theme="dark"]) .home { --home-link: var(--primary-light); }

        .hero {
          display: grid;
          grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
          align-items: center;
          gap: clamp(24px, 5vw, 64px);
          padding: clamp(24px, 4vw, 56px) 0 clamp(32px, 5vw, 64px);
        }
        .hero-kicker {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 16px;
          color: var(--text-secondary);
          font-size: var(--text-sm);
        }
        .hero-title {
          margin-bottom: 16px;
          font-size: clamp(2.125rem, 4.3vw, 3.75rem);
          line-height: 1.08;
          font-weight: 700;
          letter-spacing: -0.025em;
          text-wrap: balance;
        }
        .hero-desc {
          max-width: 34rem;
          margin-bottom: 24px;
          color: var(--text-secondary);
          font-size: clamp(1rem, 1.5vw, 1.125rem);
          line-height: 1.6;
        }
        .hero-actions { display: grid; gap: 8px; max-width: 26rem; }
        .hero-actions :global(.btn-base) {
          justify-content: flex-start;
          gap: 12px;
          height: auto;
          min-height: 60px;
          padding: 8px 16px;
          border: 1px solid var(--field-border);
          border-radius: var(--r-sm);
          background: var(--surface-2);
          color: var(--text-primary);
          box-shadow: none;
          text-align: left;
          white-space: normal;
          transition: background-color var(--dur-fast) var(--ease-out);
        }
        .hero-actions span, .hero-actions small { display: grid; line-height: 1.35; }
        .hero-actions strong { font-size: var(--text-lg); font-weight: 650; }
        .hero-actions small { color: var(--text-secondary); font-size: var(--text-xs); font-weight: 500; }
        .hero-actions :global([data-variant="primary"]) {
          background: var(--home-action);
          color: #fff;
          border-color: transparent;
        }
        .hero-actions :global([data-variant="primary"]) small { color: #fff; }
        .guide-row { display: flex; flex-wrap: wrap; gap: 4px 24px; margin-top: 8px; }
        .guide-row :global(a), .how-guide {
          display: inline-flex;
          align-items: center;
          min-height: var(--touch-target);
          padding: 0;
          color: var(--home-link);
          background: none;
          border: 0;
          font: 650 var(--text-sm) var(--font-body);
          text-decoration: underline;
          text-underline-offset: 3px;
          cursor: pointer;
        }
        .guide-row :global(a:focus-visible), .how-guide:focus-visible { outline: 2px solid var(--home-link); outline-offset: 3px; }
        .hero-actions :global(svg), .preview-location :global(svg) { flex: none; }

        .hero-preview {
          min-width: 0;
          overflow: hidden;
          border: 1px solid var(--border-subtle);
          border-radius: 20px;
          background: var(--surface-2);
        }
        .preview-map {
          position: relative;
          height: clamp(168px, 22vw, 264px);
          overflow: hidden;
          background: var(--surface-3);
        }
        .preview-map > svg { display: block; width: 100%; height: 100%; }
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
          top: 12px;
          left: 12px;
          padding: 4px 10px;
          border-radius: 6px;
          background: var(--home-action);
          color: #fff;
          font-size: var(--text-sm);
          font-weight: 600;
        }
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
          border-radius: 4px;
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
        .preview-details {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px 16px;
          padding: 16px 20px;
        }
        .preview-title { font-size: var(--text-base); font-weight: 600; }
        .preview-breed, .preview-location { font-size: var(--text-xs); color: var(--text-secondary); }
        .preview-location { display: flex; align-items: center; gap: 8px; }
        .preview-location :global(svg) { color: var(--home-link); }

        .services, .home-faq {
          padding: clamp(24px, 4vw, 56px) 0;
          border-top: 1px solid var(--border-subtle);
        }
        .services-title, .home-faq h2 {
          margin-bottom: 20px;
          font-size: clamp(1.375rem, 2.4vw, 1.875rem);
          font-weight: 600;
        }
        .services-grid {
          display: grid;
          gap: 12px;
        }
        .home-faq details { max-width:56rem; border-bottom:1px solid var(--border-subtle); }
        .home-faq summary { padding:16px 0; min-height:48px; cursor:pointer; color:var(--text-primary); font-size:var(--text-base); font-weight:600; line-height:1.5; }
        .home-faq p { margin:0 0 18px; color:var(--text-secondary); font-size:var(--text-sm); line-height:1.7; }
        .home-faq :global(a) { color:var(--home-link); text-decoration:underline; text-underline-offset:3px; }
        .service-heading h3 { margin: 0; font-size: var(--text-base); font-weight: 600; }
        .service-desc { margin: 0; color: var(--text-secondary); font-size: var(--text-sm); line-height: 1.5; }

        .services-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .services-grid :global(.service-card) {
          display: grid;
          align-content: start;
          gap: 8px;
          min-width: 0;
          padding: 16px;
          border: 1px solid var(--border-subtle);
          border-radius: 14px;
          background: var(--surface-2);
          color: var(--text-primary);
          transition: background-color var(--dur-fast) var(--ease-out);
        }
        .service-heading {
          display: grid;
          grid-template-columns: 18px minmax(0, 1fr) 16px;
          align-items: center;
          gap: 8px;
        }
        .service-heading :global(svg) { color: var(--text-secondary); }

        @media (hover: hover) and (pointer: fine) {
          .hero-actions :global(.btn-base:hover), .services-grid :global(.service-card:hover) { background: var(--surface-3); box-shadow: none; }
          .hero-actions :global([data-variant="primary"]:hover) { background: var(--home-action-hover); }
        }
        @media (max-width: 1100px) {
          .services-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 860px) {
          .hero { grid-template-columns: minmax(0, 1fr); }
          .hero-preview { width: 100%; max-width: 32rem; }
        }
        @media (max-width: 600px) {
          .services-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 480px) {
          .hero { gap: 16px; padding-top: 16px; }
          .hero-content { display: contents; }
          .hero-kicker, .hero-title, .hero-desc { margin-bottom: 0; }
          .hero-kicker, .hero-title, .hero-desc, .hero-actions { grid-column: 1; }
          .hero-actions { max-width: none; }
          .guide-row { justify-content: space-between; margin-top: -8px; }
          .preview-details { padding: 12px 16px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-actions :global(.btn-base), .services-grid :global(.service-card) { transition: none; }
        }
      `}</style>
    </div>
  );
}
