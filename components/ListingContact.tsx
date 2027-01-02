'use client';
import { useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { useAuth } from '../lib/useAuth';
import { formatPhone, maskPhone } from '../lib/utils';
import type { ContactListing } from '../lib/listingContact';
import MessageButton from './MessageButton';
import Icon from './ui/icons';
import Notice from './ui/Notice';

export default function ListingContact({ listing, phone, hidden, payWarning = false }: { listing: ContactListing; phone: string; hidden?: boolean; /** For whoever might be asked to pay before meeting. */ payWarning?: boolean }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const own = Boolean(user && user.id === listing.ownerId);
  const [revealedPhone, setRevealedPhone] = useState('');
  return <div className="listing-contact">
    {hidden ? <p className="private-contact"><Icon name="lock" size={16} aria-hidden="true" />{t(own ? 'contact_own_hidden' : 'contact_chat_only')}</p>
      : phone && (revealedPhone === phone
        ? <a className="phone-action" href={`tel:${phone}`}><Icon name="phone" size={17} aria-hidden="true" />{formatPhone(phone)}</a>
        : <button type="button" className="phone-action" onClick={() => setRevealedPhone(phone)}><Icon name="phone" size={17} aria-hidden="true" />{maskPhone(phone)} · {t('detail_show_phone')}</button>)}
    <MessageButton listing={listing} quiet={!hidden && Boolean(phone)} />
    {payWarning && <Notice icon="shield" className="pay-warning">{t('pay_warning')}</Notice>}
    <style jsx>{`
      .listing-contact{display:grid;gap:var(--sp-2)}.listing-contact :global(.pay-warning){margin:var(--sp-1) 0 0}.phone-action{display:flex;align-items:center;justify-content:center;gap:var(--sp-2);width:100%;min-height:var(--touch-target);padding:var(--sp-2) var(--sp-3);color:var(--field-label);background:var(--btn-soft);border:1px solid transparent;border-radius:var(--r-sm);font:inherit;font-size:var(--text-base);font-weight:600;text-decoration:none;cursor:pointer}.phone-action:hover{background:var(--btn-soft-hover)}.phone-action:focus-visible{outline:2px solid var(--border-focus);outline-offset:2px}.private-contact{display:flex;align-items:center;gap:var(--sp-2);margin:0;color:var(--muted);font-size:var(--text-base);line-height:1.5}
    `}</style>
  </div>;
}
