'use client';

import type { ReactNode } from 'react';
import { useLanguage } from '../../../lib/i18n';

/** Same places and sizes as the loaded page, so the photo does not move when the listing arrives. */
export default function PetDetailSkeleton({ photo }: { photo?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="page-shell page-shell--detail">
      <div className="detail-skeleton" role="status" aria-live="polite">
        <span className="sr-only">{t('detail_loading')}</span>
        <div className="heading"><div className="line status skel-row" /><div className="line title skel-row" /><div className="line place skel-row" /></div>
        <div className="photo skel-row">{photo}</div>
        <div className="line actions skel-row" />
        <div className="facts skel-row" />
        <div className="contact skel-row" />
      </div>
      <style jsx>{`
        .page-shell--detail { width:min(100%, var(--container-xl)); }
        .detail-skeleton {
          display:grid; grid-template-columns:minmax(0, 1.45fr) minmax(365px, 1fr); grid-template-rows:auto auto 1fr auto;
          grid-template-areas:"photo title" "photo actions" "photo contact" "facts facts"; gap:18px clamp(20px, 3vw, 36px); align-items:start;
          padding-top:44px; margin-bottom:var(--sp-5);
        }
        .heading { grid-area:title; display:grid; gap:10px; }
        .line, .photo, .facts, .contact { background:var(--thumb-bg); border-radius:var(--r-sm); }
        .status { width:55%; height:32px; }
        .title { width:75%; height:36px; }
        .place { width:40%; height:20px; }
        .photo { grid-area:photo; aspect-ratio:1.3; border-radius:var(--r-lg); }
        .photo :global(img) { object-fit:cover; }
        .actions { grid-area:actions; height:50px; border-radius:var(--r-md); }
        .facts { grid-area:facts; height:200px; border-radius:var(--r-md); }
        .contact { grid-area:contact; align-self:stretch; min-height:256px; border-radius:var(--r-md); }
        .sr-only { position:absolute; width:1px; height:1px; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
        /* The back button above is taller on touch screens. */
        @media (pointer: coarse) { .detail-skeleton { padding-top:52px; } }
        @media (max-width: 900px) {
          .detail-skeleton { grid-template-columns:minmax(0, 1fr); grid-template-areas:"title" "photo" "actions" "facts" "contact"; grid-template-rows:auto; gap:var(--sp-4); padding-top:46px; }
          .heading { gap:6px; }
          .title { height:26px; }
          .place { display:none; }
          .facts { height:240px; }
          .photo { aspect-ratio:3 / 2; }
        }
        @media (max-width: 640px) {
          .detail-skeleton { gap:var(--sp-3); }
          .photo { aspect-ratio:1.08; }
        }
      `}</style>
    </div>
  );
}
