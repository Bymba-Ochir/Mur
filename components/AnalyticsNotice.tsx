'use client';
import { useLanguage } from '../lib/i18n';
import { setConsentStatus, useAnalyticsConsent } from '../lib/analyticsConsent';
import Icon from './ui/icons';

// Апп cookie хэрэглэдэггүй тул энэ нь "cookie" баннер биш — зөвхөн нэргүй
// статистик (Vercel Analytics/Speed Insights) цуглуулдгийг мэдэгдэх,
// хэрэглэгчид зөвшөөрөх/татгалзах боломж өгөх хөнгөн мэдэгдэл юм. Хуудасны төгсгөлд,
// хөл хэсгийн өмнө байрладаг тул товч, талбарыг халхлахгүй.
export default function AnalyticsNotice() {
  const { t } = useLanguage();
  // localStorage-тэй синхрончлогдсон зөвшөөрөл — useSyncExternalStore.
  // server дээр 'declined' → анхны анивчилтгүй; null (шийдээгүй) үед л харуулна
  const consent = useAnalyticsConsent();
  const visible = consent === null;

  function choose(status: 'accepted' | 'declined') {
    setConsentStatus(status);
  }

  if (!visible) return null;

  return (
    <div className="analytics-notice" role="region" aria-label={t('consent_text')}>
      <span className="notice-icon" aria-hidden="true"><Icon name="info" size={19} /></span>
      <p>{t('consent_text')} <a href="/privacy">{t('footer_privacy')}<Icon name="arrowRight" size={14} /></a></p>
      <div className="analytics-actions">
        <button type="button" onClick={() => choose('accepted')} className="accept">{t('consent_accept')}</button>
        <button type="button" onClick={() => choose('declined')} className="decline">{t('consent_decline')}</button>
      </div>

      <style jsx>{`
        .analytics-notice {
          width: min(760px, calc(100% - 32px)); margin: 0 auto var(--sp-6);
          display: grid; grid-template-columns:36px minmax(0,1fr) auto; align-items: center; gap: var(--sp-3);
          background: var(--card); color: var(--ink);
          border: 1px solid var(--line); border-radius:var(--r-lg);
          padding: var(--sp-3) var(--sp-4);
          font-size: var(--text-base);
        }
        .notice-icon{display:grid;place-items:center;width:36px;height:36px;color:var(--field-label);background:var(--eyebrow-bg);border-radius:var(--r-sm)}
        .analytics-notice p { margin: 0; line-height: 1.4; }
        .analytics-notice a { color: var(--field-label); font-weight: 600; white-space: nowrap; }
        .analytics-notice a :global(svg) { display: inline; vertical-align: -2px; }
        .analytics-actions { display: flex; gap: var(--sp-2); }
        .analytics-actions button {
          min-height: var(--touch-target); border: none; border-radius: var(--r-md); padding: 8px 14px;
          font-weight: 600; font-size: var(--text-xs); cursor: pointer;
        }
        .accept { background: var(--primary-dark); color: var(--text-on-accent); }
        .decline { background: transparent; color: var(--text-primary); border: 1px solid var(--field-border); }
        .analytics-actions button:focus-visible,.analytics-notice a:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}
        @media (max-width: 767px) {
          .analytics-notice {
            grid-template-columns: minmax(0, 1fr);
            gap: 8px;
            padding: var(--sp-3);
            border-radius: var(--r-md);
            font-size: var(--text-xs);
          }
          .notice-icon { display: none; }
          .analytics-notice p { line-height: 1.3; }
          .analytics-actions button { flex: 1; }
        }
      `}</style>
    </div>
  );
}
