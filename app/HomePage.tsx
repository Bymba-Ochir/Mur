'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useLanguage } from '../lib/i18n';
import HomePreview from '../components/HomePreview';
import OwnerCard from '../components/OwnerCard';
import Button from '../components/ui/Button';
import Icon from '../components/ui/icons';

const services = [
  { href: '/adoptions', icon: 'heart', title: 'services_adopt', description: 'services_adopt_desc' },
  { href: '/sitting', icon: 'home', title: 'services_sitting', description: 'services_sitting_desc' },
  { href: '/clinics', icon: 'cross', title: 'services_clinics', description: 'services_clinics_desc' },
  { href: '/assistant', icon: 'bot', title: 'services_assistant', description: 'services_assistant_desc' },
] as const;

export default function Home({ firstPhoto }: { firstPhoto?: ReactNode }) {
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
            <Link href="/listings" className="text-link">{t('view_all_listings')}<Icon name="arrowRight" size={16} /></Link>
            <button type="button" className="text-link how-guide" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event('mur:open-onboarding'))}>
              {t('how_open_guide')}<Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>

        <HomePreview firstPhoto={firstPhoto} />
      </section>

      <OwnerCard />

      <section className="home-faq" aria-labelledby="home-faq-heading">
        <h2 id="home-faq-heading">{t('home_faq_title')}</h2>
        {([
          { question: 'home_faq_lost_question', answer: 'home_faq_lost_answer', link: 'home_faq_lost_link', href: '/report-lost' },
          { question: 'home_faq_found_question', answer: 'home_faq_found_answer', link: 'home_faq_found_link', href: '/report-found' },
          { question: 'home_faq_seen_question', answer: 'home_faq_seen_answer', link: 'home_faq_seen_link', href: '/listings?status=lost&seen=1' },
        ] as const).map(({ question, answer, link, href }) => (
          <details key={question}>
            <summary>{t(question)}</summary>
            <p>{t(answer)}</p>
            <Link href={href} className="text-link">{t(link)}<Icon name="arrowRight" size={16} /></Link>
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
          --home-action: var(--primary-dark);
          --home-action-hover: color-mix(in srgb, var(--primary-dark) 88%, #000);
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
          font-size: var(--text-base);
        }
        .hero-title {
          margin-bottom: 16px;
          font-size: var(--text-display);
          line-height: 1.08;
          font-weight: 700;
          letter-spacing: -0.025em;
          text-wrap: balance;
        }
        .hero-desc {
          max-width: 34rem;
          margin-bottom: 24px;
          color: var(--text-secondary);
          font-size: var(--text-lg);
          line-height: 1.6;
        }
        .hero-actions { display: grid; gap: 8px; max-width: 26rem; }
        .hero-actions :global(.btn-base) {
          justify-content: flex-start;
          gap: 12px;
          height: auto;
          min-height: 60px;
          padding: 8px 16px;
          border: 1px solid transparent;
          border-radius: var(--r-sm);
          background: var(--btn-soft);
          color: var(--text-primary);
          box-shadow: none;
          text-align: left;
          white-space: normal;
          transition: background-color var(--dur-fast) var(--ease-out);
        }
        .hero-actions span, .hero-actions small { display: grid; line-height: 1.35; }
        .hero-actions strong { font-size: var(--text-lg); font-weight: 600; }
        .hero-actions small { color: var(--text-secondary); font-size: var(--text-xs); font-weight: 400; }
        .hero-actions :global([data-variant="primary"]) {
          background: var(--home-action);
          color: #fff;
          border-color: transparent;
        }
        .hero-actions :global([data-variant="primary"]) small { color: #fff; }
        .guide-row { display: flex; flex-wrap: wrap; gap: 4px 24px; margin-top: 8px; }
        .guide-row :global(a:focus-visible), .how-guide:focus-visible { outline: 2px solid var(--home-link); outline-offset: 3px; }
        .hero-actions :global(svg) { flex: none; color: var(--field-label); }
        .hero-actions :global([data-variant="primary"] svg) { color: inherit; }

        .services, .home-faq {
          padding: clamp(24px, 4vw, 56px) 0;
          border-top: 1px solid var(--border-subtle);
        }
        .services-title, .home-faq h2 {
          margin-bottom: 20px;
          font-size: var(--text-2xl);
        }
        .services-grid {
          display: grid;
          gap: 12px;
        }
        .home-faq details { border:1px solid var(--border-subtle); border-radius:var(--r-md); background:var(--surface-2); }
        .home-faq details + details { margin-top:8px; }
        .home-faq summary { display:flex; align-items:center; justify-content:space-between; gap:var(--sp-3); padding:var(--sp-3) var(--sp-4); min-height:52px; border-radius:var(--r-md); cursor:pointer; color:var(--text-primary); font-size:var(--text-base); font-weight:600; line-height:1.5; }
        .home-faq details > :global(.text-link) { margin:0 16px 8px; }
        .home-faq p { max-width:70ch; margin:0; padding:0 16px; color:var(--text-secondary); font-size:var(--text-base); line-height:1.7; }
        .service-heading h3 { margin: 0; font-size: var(--text-base); font-weight: 600; }
        .service-desc { margin: 0; color: var(--text-secondary); font-size: var(--text-base); line-height: 1.5; }

        .services-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .services-grid :global(.service-card) {
          display: grid;
          align-content: start;
          gap: 8px;
          min-width: 0;
          padding: 16px;
          border: 1px solid var(--border-subtle);
          border-radius: var(--r-md);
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
          .home-faq summary:hover { background: var(--surface-3); }
          .hero-actions :global([data-variant="primary"]:hover) { background: var(--home-action-hover); }
        }
        @media (max-width: 1100px) {
          .services-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 860px) {
          .hero { grid-template-columns: minmax(0, 1fr); }
        }
        @media (max-width: 600px) {
          .services-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (min-width: 600px) and (max-width: 860px) {
          .hero { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 0 24px; }
          .hero-content { display: contents; }
          .hero-kicker, .hero-title, .hero-desc { grid-column: 1 / -1; }
          .hero-actions, .guide-row { grid-column: 1; }
          .hero :global(.hero-preview) { grid-area: 4 / 2 / span 2; }
        }
        @media (max-width: 599px) { .hero-actions { max-width: none; } }
        @media (max-width: 480px) {
          .hero { gap: 16px; padding-top: 16px; }
          .hero-content { display: contents; }
          .hero-kicker, .hero-title, .hero-desc { margin-bottom: 0; }
          .hero-kicker, .hero-title, .hero-desc, .hero-actions { grid-column: 1; }
          .guide-row { justify-content: space-between; margin-top: -8px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hero-actions :global(.btn-base), .services-grid :global(.service-card) { transition: none; }
        }
      `}</style>
    </div>
  );
}
