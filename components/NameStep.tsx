'use client';
import { useState, type FormEvent } from 'react';
import { useLanguage } from '../lib/i18n';
import { saveMyName } from '../lib/profileService';
import { isPublicNamePart } from '../lib/publicName';
import { getErrorMessage } from '../lib/utils';
import Button from './ui/Button';
import { Input } from './ui/Input';
import styles from '../app/recovery.module.css';

/** Asked once after sign-in, so nobody is shown to others under part of their email address. */
export default function NameStep({ onDone }: { onDone: () => void }) {
  const { t } = useLanguage();
  const [surname, setSurname] = useState('');
  const [given, setGiven] = useState('');
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const problem = (value: string) => (checked && !isPublicNamePart(value) ? t('name_step_invalid') : undefined);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setChecked(true); setError('');
    const wrong = !isPublicNamePart(surname) ? 'surname' : !isPublicNamePart(given) ? 'given-name' : null;
    if (wrong) { document.getElementById(wrong)?.focus(); return; }
    setSaving(true);
    try {
      await saveMyName(surname, given);
      onDone();
    } catch (reason) { setError(getErrorMessage(reason)); setSaving(false); }
  }

  return (
    <form onSubmit={save} noValidate>
      <p className={styles.desc}>{t('name_step_desc')}</p>
      <div className={styles.fields}>
        <Input id="surname" label={t('name_step_surname')} hint={t('name_step_surname_hint')} error={problem(surname)} value={surname} onChange={event => setSurname(event.target.value)} autoComplete="family-name" maxLength={49} required disabled={saving} />
        <Input id="given-name" label={t('name_step_given')} error={problem(given)} value={given} onChange={event => setGiven(event.target.value)} autoComplete="given-name" maxLength={49} required disabled={saving} />
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <Button type="submit" className={styles.action + ' ' + styles.primary} disabled={saving} aria-busy={saving}>{t(saving ? 'profile_saving' : 'name_step_save')}</Button>
    </form>
  );
}
