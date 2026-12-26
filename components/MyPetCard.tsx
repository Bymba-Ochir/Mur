'use client';
import { useState } from 'react';
import Image from 'next/image';
import Button from './ui/Button';
import ReportLostPetButton from './ReportLostPetButton';
import Icon, { type IconName } from './ui/icons';
import { useLanguage } from '../lib/i18n';
import { vaccineStatus } from '../lib/vaccineService';
import type { MyPet, VaccineStatus } from '../lib/types';

const STATUS_ICON: Record<VaccineStatus, IconName> = { overdue: 'alert', soon: 'bell', ok: 'check', none: 'calendar' };

export default function MyPetCard({ pet, selected, onSelect, onDateChange, onDelete, onEdit, dateBusy = false }: { pet: MyPet; selected: boolean; onSelect: () => void; onDateChange: (date: string) => Promise<void>; onDelete: () => void; onEdit?: () => void; dateBusy?: boolean }) {
  const { t, lang } = useLanguage();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const value = draft ?? pet.nextVaccineDate ?? '';
  const changed = value !== (pet.nextVaccineDate || '');
  async function saveDate() {
    if (saving || dateBusy || !changed) return;
    setSaving(true); setError('');
    try { await onDateChange(value); setDraft(null); }
    catch { setError(lang === 'mn' ? 'Огноо хадгалагдсангүй. Дахин оролдоно уу.' : 'Date was not saved. Please try again.'); }
    finally { setSaving(false); }
  }
  const status = vaccineStatus(pet.nextVaccineDate);
  const statusLabel = status === 'overdue' ? t('mypets_status_overdue') : status === 'soon' ? t('mypets_status_soon') : status === 'ok' ? t('mypets_status_ok') : t('mypets_status_none');
  const typeLabel = pet.type === 'Нохой' ? t('type_dog') : pet.type === 'Муур' ? t('type_cat') : t('type_other');
  const panelId = `health-panel-${pet.id}`;
  const moreId = `pet-more-${pet.id}`;

  return <article className={`pet-card${selected ? ' selected' : ''}`}>
    <div className="pet-icon" aria-hidden="true">{pet.photoUrl ? <Image src={pet.photoUrl} alt="" width={48} height={48} unoptimized className="pet-thumbnail" /> : <Icon name="paw" size={26} />}</div>
    <div className="pet-info"><div className="pet-heading"><div><h3>{pet.name}</h3><p>{typeLabel}</p></div><span className={`vaccine-status ${status}`}><Icon name={STATUS_ICON[status]} size={14} />{statusLabel}</span></div>{pet.markings && <p className="pet-markings">{pet.markings}</p>}<div className="pet-facts">{pet.age && <span>{pet.age}</span>}{pet.breed && <span>{pet.breed}</span>}{pet.weight != null && <span>{pet.weight} {t('profiles_weight_chip')}</span>}</div><label className="date-field" htmlFor={`vaccine-date-${pet.id}`}><span>{t('mypets_vaccine_date_update')}</span><input id={`vaccine-date-${pet.id}`} type="date" className="field" value={value} onChange={(event) => { setDraft(event.target.value); setError(''); }} disabled={dateBusy || saving} aria-describedby={error ? `date-error-${pet.id}` : undefined} /></label>{changed && <div className="date-edit-actions"><Button size="sm" variant="primary" disabled={saving || dateBusy} aria-busy={saving} onClick={() => void saveDate()}>{t('detail_save')}</Button><Button size="sm" variant="ghost" disabled={saving || dateBusy} onClick={() => { setDraft(null); setError(''); }}>{t('detail_cancel')}</Button></div>}{error && <p id={`date-error-${pet.id}`} role="alert">{error}</p>}</div>
    <div className="pet-actions">
      <Button size="sm" onClick={onSelect} aria-expanded={selected} aria-controls={panelId}><Icon name="cross" size={16} />{t('mypets_open_health')}</Button>
      <ReportLostPetButton petId={pet.id} />
      <button type="button" className="more-toggle" aria-expanded={moreOpen} aria-controls={moreId} onClick={() => setMoreOpen(!moreOpen)}>{t('mypets_more')}<Icon name="arrowRight" size={15} className={moreOpen ? 'toggle-arrow open' : 'toggle-arrow'} /></button>
      <div className="more-actions" id={moreId} hidden={!moreOpen}>
        {onEdit && <Button variant="secondary" size="sm" onClick={onEdit}><Icon name="pencil" size={15} />{t('mypets_edit')}</Button>}
        <Button as="link" href={`/profiles/mypet/${pet.id}`} variant="secondary" size="sm"><Icon name="eye" size={15} />{t('profiles_view_profile')}</Button>
        <Button variant="secondary" size="sm" onClick={onDelete} aria-label={`${pet.name} — ${t('mypets_delete')}`}><Icon name="trash" size={15} />{t('mypets_delete')}</Button>
      </div>
    </div>
    <style jsx>{`
      .pet-icon :global(.pet-thumbnail){width:100%;height:100%;object-fit:cover;border-radius:var(--r-md)}.pet-markings{margin-top:var(--sp-2);color:var(--muted);font-size:var(--text-xs);line-height:1.5;overflow-wrap:anywhere}
      .pet-icon :global(.pet-thumbnail){width:100%;height:100%;object-fit:cover;border-radius:inherit}.pet-markings{margin-top:var(--sp-2);color:var(--text-secondary);font-size:var(--text-xs);line-height:1.5;overflow-wrap:anywhere}
      .date-edit-actions{display:flex;flex-wrap:wrap;gap:var(--sp-2);margin-top:var(--sp-2)}[role="alert"]{color:var(--danger);font-size:var(--text-sm);margin-top:var(--sp-2)}
      .pet-card{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:var(--sp-4);padding:var(--sp-4);background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);box-shadow:var(--shadow-xs);transition:border-color var(--dur-fast) var(--ease-out),box-shadow var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out)}.pet-card:hover{border-color:var(--primary-light);box-shadow:var(--shadow-sm);transform:translateY(-1px)}.pet-card.selected{border-color:var(--border-focus);box-shadow:0 0 0 2px color-mix(in srgb,var(--primary) 16%,transparent)}.pet-icon{display:flex;align-items:center;justify-content:center;width:3rem;height:3rem;color:var(--field-label);background:var(--eyebrow-bg);border-radius:var(--r-md)}.pet-info{min-width:0}.pet-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--sp-3)}.pet-heading h3{margin:0;color:var(--ink);font-family:var(--font-display);font-size:var(--text-lg)}.pet-heading p{margin:2px 0 0;color:var(--muted);font-size:var(--text-xs)}.vaccine-status{display:inline-flex;align-items:center;gap:var(--sp-1);padding:5px 8px;color:var(--muted);background:var(--surface-3);border-radius:var(--r-pill);font-size:var(--text-2xs);font-weight:750;white-space:nowrap}.vaccine-status.overdue{color:var(--danger);background:var(--alert-bg)}.vaccine-status.soon{color:var(--danger);background:color-mix(in srgb,var(--accent) 10%,var(--card))}.vaccine-status.ok{color:var(--success-text);background:var(--success-bg)}.pet-facts{display:flex;flex-wrap:wrap;gap:var(--sp-1);margin-top:var(--sp-2)}.pet-facts span{padding:3px 8px;color:var(--field-label);background:var(--surface-3);border-radius:var(--r-pill);font-size:var(--text-2xs);font-weight:650}.date-field{display:flex;align-items:center;gap:var(--sp-2);margin-top:var(--sp-3);color:var(--muted);font-size:var(--text-xs)}.date-field .field{width:auto;min-height:2.25rem;padding:5px 8px;font-size:var(--text-xs)}.pet-actions{display:flex;align-items:stretch;min-width:11rem;flex-direction:column;gap:var(--sp-2)}.more-toggle{display:flex;align-items:center;justify-content:flex-start;gap:var(--sp-1);min-height:var(--touch-target);padding:0 var(--sp-3);color:var(--field-label);background:none;border:0;border-radius:var(--r-md);font:650 var(--text-xs) var(--font-body);cursor:pointer}.more-actions:not([hidden]){display:grid;gap:var(--sp-2)}.more-toggle:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}:global(.toggle-arrow){transition:transform var(--dur-fast) var(--ease-out)}:global(.toggle-arrow){transform:rotate(90deg)}:global(.toggle-arrow.open){transform:rotate(-90deg)}.pet-actions :global(.btn-base){justify-content:flex-start;width:100%}
      @media(max-width:760px){.pet-card{grid-template-columns:auto minmax(0,1fr)}.pet-actions{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}.pet-actions :global(.btn-base),.more-toggle{justify-content:center}.more-toggle,.more-actions{grid-column:1/-1}}@media(max-width:520px){.pet-card{grid-template-columns:1fr;padding:var(--sp-3);border-radius:var(--r-md)}.pet-icon{width:4rem;height:4rem}.pet-heading{align-items:flex-start;flex-direction:column}.date-field{align-items:stretch;flex-direction:column}.date-field .field{width:100%}.pet-actions{grid-column:auto;grid-template-columns:1fr}.pet-actions :global(.btn-base){justify-content:center}}@media(prefers-reduced-motion:reduce){.pet-card,:global(.toggle-arrow){transition:none}.pet-card:hover{transform:none}}
    `}</style>
  </article>;
}
