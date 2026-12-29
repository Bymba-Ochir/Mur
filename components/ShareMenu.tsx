'use client';
import { useCallback, useState, type ReactNode } from 'react';
import { useLanguage } from '../lib/i18n';
import ShareButtons from './ShareButtons';
import Button from './ui/Button';
import Icon from './ui/icons';
import Modal from './ui/Modal';

/** One share button; the link, Facebook and any extra tools (children) open in a dialog. */
export default function ShareMenu({ url, title, children }: { url: string; title: string; children?: ReactNode }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return <>
    <Button variant="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon name="share" size={18} aria-hidden="true" /> {t('share_native')}
    </Button>
    <Modal open={open} onClose={close} title={t('detail_share_heading')} closeLabel={t('sightings_close')} width="lg">
      <div className="share-menu">
        <ShareButtons url={url} title={title} />
        {children}
      </div>
      <style jsx>{`
        .share-menu :global(.share-btn) {
          border: 1px solid transparent; border-radius: var(--r-sm);
          background: var(--btn-soft); color: var(--field-label); font-size: var(--text-base);
          transition: background-color var(--dur-fast) var(--ease-out);
        }
        .share-menu :global(.share-btn:hover) { background: var(--btn-soft-hover); transform: none; box-shadow: none; filter: none; }
        .share-menu :global(.btn-base) { border-radius: var(--r-sm); }
        @media (max-width: 560px) { .share-menu :global(.btn-base) { width: 100%; } }
        @media (prefers-reduced-motion: reduce) { .share-menu :global(.share-btn) { transition: none; } }
      `}</style>
    </Modal>
  </>;
}
