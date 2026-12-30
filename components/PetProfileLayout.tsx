'use client';
import ListingContact from './ListingContact';
import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { useCurrentLocation } from '../lib/useCurrentLocation';
import { useLanguage, type TranslationKey } from '../lib/i18n';
import { areaName } from '../lib/areaNames';
import { formatPetAge } from '../lib/petAge';
import { getBreedLabel } from '../lib/petBreeds';
import { formatDate } from '../lib/dateTime';
import { relativeTime } from '../lib/relativeTime';
import { vaccineStatus } from '../lib/vaccineService';
import PetIcon from './PetIcon';
import Button from './ui/Button';
import ReportLostPetButton from './ReportLostPetButton';
import Icon, { type IconName } from './ui/icons';
import ShareMenu from './ShareMenu';
import type { PetProfileData, VaccineStatus } from '../lib/types';

const VAX_STATUS: Record<VaccineStatus, { label: TranslationKey; icon: IconName }> = {
  overdue: { label: 'mypets_status_overdue', icon: 'alert' },
  soon: { label: 'mypets_status_soon', icon: 'bell' },
  ok: { label: 'mypets_status_ok', icon: 'check' },
  none: { label: 'mypets_status_none', icon: 'calendar' },
};

export default function PetProfileLayout({
  data, healthSection,
}: {
  data: PetProfileData;
  healthSection?: ReactNode;
}) {
  const { t, lang } = useLanguage();
  const [tab, setTab] = useState<'photo' | 'history' | 'health'>('photo');

  const url = useCurrentLocation();

  const typeLabel = data.type === 'Муур' ? t('type_cat') : data.type === 'Нохой' ? t('type_dog') : t('type_other');
  const shareTitle = (data.kind === 'adoption' ? t('adoptions_eyebrow') + ': ' : '') + typeLabel + (data.name ? ' — ' + data.name : '');
  const genderLabel = data.gender === 'Эрэгтэй' ? t('gender_male') : data.gender === 'Эмэгтэй' ? t('gender_female') : data.gender;
  const tabs: Array<{ key: 'photo' | 'history' | 'health'; label: string }> = [
    { key: 'photo', label: t('profiles_tab_photo') },
    { key: 'history', label: t('profiles_tab_history') },
  ];
  if (healthSection) {
    tabs.push({ key: 'health', label: t('profiles_tab_health') });
  }

  const vaxStatus = data.nextVaccineDate ? vaccineStatus(data.nextVaccineDate) : null;
  const vaxLabel = vaxStatus ? VAX_STATUS[vaxStatus] : null;

  return (
    <div className="profile-page">
      <div className="detail-back"><Button as="link" href={data.kind === 'mypet' ? '/my-pets' : `/adoptions/${data.id}`} variant="ghost" size="sm"><Icon name="arrowLeft" size={16} />{t(data.kind === 'mypet' ? 'profiles_back_to_pets' : 'profiles_back_to_listing')}</Button></div>
      {/* Header */}
      <div className="profile-header">
        <div className="avatar">
          {data.photoUrl ? (
            <Image
              src={data.photoUrl}
              alt={data.name || typeLabel}
              fill
              sizes="128px"
              className="avatar-image"
            />
          ) : (
            <span className="avatar-placeholder">
              <PetIcon type={data.type} size={72} />
            </span>
          )}
        </div>
        <h1 className="profile-name">{data.name || typeLabel}</h1>
        <p className="profile-type">{typeLabel}</p>

        <div className="chips">
          {data.breed && <span className="chip">{getBreedLabel(data.breed, lang)}</span>}
          {data.age && <span className="chip">{formatPetAge(data.age, lang)}</span>}
          {data.gender && data.gender !== 'Тодорхойгүй' && (
            <span className="chip">{genderLabel}</span>
          )}
          {data.weight != null && <span className="chip">{data.weight} {t('profiles_weight_chip')}</span>}
        </div>

        {vaxStatus && vaxLabel && (
          <div className={`vax-status vax-${vaxStatus}`}>
            <Icon name={vaxLabel.icon} size={15} /> {t(vaxLabel.label)}
            {data.nextVaccineName && <span> · {data.nextVaccineName}</span>}
          </div>
        )}
      </div>

      {data.kind === 'mypet' && data.isOwner && <div className="report-lost-action"><ReportLostPetButton petId={data.id} size="md" /></div>}

      {/* Tabs */}
      <div className="tab-bar" role="tablist">
        {tabs.map((tabItem) => (
          <button
            key={tabItem.key}
            role="tab"
            aria-selected={tab === tabItem.key}
            className={`tab ${tab === tabItem.key ? 'active' : ''}`}
            onClick={() => setTab(tabItem.key)}
          >
            {tabItem.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        {tab === 'photo' && (
          <div>
            {data.photoUrl ? (
              <div className="photo-box">
                <Image
                  src={data.photoUrl}
                  alt={data.name || typeLabel}
                  fill
                  sizes="(max-width: 640px) 100vw, 520px"
                  className="profile-photo"
                  priority
                />
              </div>
            ) : (
              <div className="photo-box placeholder">
                <PetIcon type={data.type} size={80} />
              </div>
            )}
            {data.description && (
              <p className="description">{data.description}</p>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="history-card">
            <p className="history-item">
              <strong>{data.kind === 'adoption' ? t('profiles_history_adoption') : t('profiles_history_registered')}</strong>
            </p>
            <p className="history-date">{formatDate(data.createdAt, lang)} · {relativeTime(data.createdAt, lang)}</p>
          </div>
        )}

        {tab === 'health' && healthSection && (
          <div>{healthSection}</div>
        )}
      </div>

      {/* Contact (adoption only) */}
      {data.kind === 'adoption' && (data.ownerId || data.phone || data.district || data.place) && (
        <div className="contact-card">
          <h2 className="section-title">{t('profiles_contact_title')}</h2>
          {data.district && <p><strong>{t('detail_district')}</strong> {areaName(data.district, lang)}</p>}
          {data.place && <p><strong>{t('detail_place')}</strong> {data.place}</p>}
          <div className="phone-row"><ListingContact listing={{ kind: 'adoption', id: data.id, ownerId: data.ownerId ?? null }} phone={data.phone ?? ''} hidden={data.phoneHidden} /></div>
        </div>
      )}

      {/* Only the owner can open a private record, so there is nothing to share from it. */}
      {data.kind === 'adoption' && <div className="share-section"><ShareMenu url={url} title={shareTitle} /></div>}

      {data.kind === 'mypet' && (
        <p className="owner-notice">{t('profiles_owner_only')}</p>
      )}

      <style jsx>{`
        .profile-page { max-width: 640px; margin: 0 auto; }
        .report-lost-action { display:flex;justify-content:center;margin-bottom:var(--sp-4); }

        .profile-header {padding:var(--sp-4) 0;border-bottom:1px solid var(--border-subtle);margin-bottom:var(--sp-3);text-align:center;}
        .avatar {
          width: 128px; height: 128px; border-radius: 50%; overflow: hidden;
          background: var(--thumb-bg); position: relative; margin: 0 auto var(--sp-3);
          border: 3px solid var(--glass-border);
        }
        .avatar-placeholder {
          width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
          color: var(--field-label); background: var(--glass-bg); border-radius: 50%;
        }
        .avatar :global(.avatar-image),.photo-box :global(.profile-photo){object-fit:cover}
        .avatar :global(.avatar-image){border-radius:50%}
        .profile-name {
          font-family: var(--font-display); font-size: var(--text-2xl); font-weight: 700;
          color: var(--ink); margin-bottom: 4px;
        }
        .profile-type { font-size: var(--text-base); color: var(--muted); margin-bottom: var(--sp-2); }
        .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
        .chip {
          display: inline-block; font-size: var(--text-xs); padding: 4px 12px;
          background: var(--surface-3); border-radius: var(--r-pill);
          color: var(--field-label); font-weight: 600;
        }
        .vax-status { margin-top: var(--sp-3); padding: 4px 12px; border-radius: var(--r-pill); background: var(--surface-3); font-size: var(--text-xs); font-weight: 600; display: inline-flex; align-items: center; gap: var(--sp-1); }
        .vax-status span{font-weight:400}
        .vax-overdue,.vax-soon{color:var(--danger);background:var(--alert-bg)}.vax-ok{color:var(--success);background:var(--success-bg)}.vax-none{color:var(--muted)}

        .tab-bar {
          display: flex; gap: 2px; margin-bottom: var(--sp-4);
          background: var(--card); border: 1px solid var(--line); border-radius: var(--r-md); padding: 4px;
        }
        .tab {
          flex: 1; min-height: var(--touch-target); padding: 8px 12px; border: none; border-radius: var(--r-sm);
          background: transparent; font-family: var(--font-body); font-size: var(--text-xs);
          font-weight: 600; color: var(--muted); cursor: pointer;
          transition: all 0.15s ease;
        }
        .tab.active {background:var(--eyebrow-bg); color: var(--field-label); }
        .tab:hover:not(.active) { color: var(--field-label); }

        .tab-content { margin-bottom: var(--sp-4); }
        .photo-box {
          width: 100%; aspect-ratio: 4/3; background: var(--thumb-bg);
          border-radius: var(--r-lg); overflow: hidden; position: relative;
          display: flex; align-items: center; justify-content: center;
        }
        .photo-box.placeholder { aspect-ratio: 16/9; color: var(--field-label); }
        .description { margin-top: var(--sp-3); font-size: var(--text-base); color: var(--muted); line-height: 1.6; white-space: pre-wrap; }

        .history-card {
          padding: var(--sp-4); background: var(--card); border: 1px solid var(--line);
          border-radius: var(--r-lg);
        }
        .history-item { font-size: var(--text-base); margin-bottom: 4px; }
        .history-date { font-size: var(--text-xs); color: var(--muted); }

        .contact-card {
          padding: var(--sp-4); background: var(--card); border: 1px solid var(--line);
          border-radius: var(--r-lg); margin-bottom: var(--sp-4);
        }
        .section-title { font-size: var(--text-base); font-weight: 600; color: var(--ink); margin-bottom: var(--sp-2); }
        .contact-card p { font-size: var(--text-xs); margin: 4px 0; }
        .phone-link { font-size: var(--text-base); font-weight: 600; color: var(--field-label); text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
        .phone-row{margin-top:var(--sp-2)}

        .share-section { text-align: center; margin: var(--sp-4) 0; }

        .owner-notice { text-align: center; font-size: var(--text-xs); color: var(--muted); margin-top: var(--sp-4); }
        @media(max-width:640px){
          .profile-page{width:100%}
          .profile-header{padding:var(--sp-3) 0 var(--sp-4)}
          .avatar{width:96px;height:96px;margin-bottom:var(--sp-2)}
          .avatar-placeholder :global(svg){width:54px;height:54px}
          .profile-name{font-size:var(--text-xl)}
          .chips{gap:5px}
          .chip{padding:4px 9px;font-size:var(--text-xs)}
          .vax-status{max-width:100%;align-items:flex-start;flex-wrap:wrap;justify-content:center;line-height:1.45}
          .tab-bar{position:sticky;top:calc(var(--nav-h) + 8px);z-index:8;overflow-x:auto;scrollbar-width:none}
          .tab{min-width:max-content;min-height:var(--touch-target);padding-inline:var(--sp-3)}
          .photo-box{border-radius:var(--r-md)}.photo-box:not(.placeholder){aspect-ratio:1}
          .description,.history-card,.contact-card{font-size:var(--text-base)}
          .history-card,.contact-card{padding:var(--sp-3);border-radius:var(--r-md)}
          .phone-link,.phone-row :global(.reveal-phone){width:100%;justify-content:center;min-height:var(--touch-target)}
        }
        @media(max-width:380px){.tab{font-size:var(--text-xs)}.profile-header{padding-top:var(--sp-2)}}
      `}</style>
    </div>
  );
}
