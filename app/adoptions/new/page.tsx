'use client';
import AdoptionForm from '../../../components/AdoptionForm';
import { useLanguage } from '../../../lib/i18n';

export default function NewAdoptionPage() {
  const { t } = useLanguage();
  return (
    <div className="page-shell">
      <div className="page-header">
        <h1>{t('adoptions_new_title')}</h1>
        <p>{t('adoptions_new_desc')}</p>
      </div>
      <AdoptionForm />
    </div>
  );
}
