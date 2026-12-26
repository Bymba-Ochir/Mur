'use client';

import { useLanguage } from '../../lib/i18n';

export default function FieldHint({ mn, en, id }: { mn: string; en: string; id?: string }) {
  const { lang } = useLanguage();
  return <p id={id} className="field-hint">{lang === 'mn' ? mn : en}<style jsx>{`
    .field-hint { margin: 4px 2px 8px; color: var(--muted); font-size: var(--text-2xs); line-height: 1.5; }
  `}</style></p>;
}
