'use client';
import Button from './Button';
import Icon from './icons';
import { useLanguage } from '../../lib/i18n';

/** Хоосон жагсаалтаас МӨР-ийн ажиллаж байгаа хэсэг рүү хөтөлнө. */
export default function EmptyLinks() {
  const { t } = useLanguage();
  return (
    <div className="empty-links">
      <Button as="link" href="/listings" variant="secondary"><Icon name="search" size={16} />{t('empty_try_listings')}</Button>
      <Button as="link" href="/clinics" variant="secondary"><Icon name="cross" size={16} />{t('empty_try_clinics')}</Button>
      <style jsx>{`
        .empty-links { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--sp-2); }
        .empty-links :global(.btn-base) { min-height: var(--touch-target); }
        @media (max-width: 480px) {
          .empty-links { flex-direction: column; }
          .empty-links :global(.btn-base) { width: 100%; justify-content: center; }
        }
      `}</style>
    </div>
  );
}
