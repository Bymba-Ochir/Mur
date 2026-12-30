'use client';
import type { ReactNode } from 'react';

/** Three prints walking to the right: the tracks the name МӨР stands for. */
function Tracks({ leaving = false }: { leaving?: boolean }) {
  return (
    <svg width="78" height="36" viewBox="0 0 78 36" fill="currentColor" focusable="false">
      {[0, 1, 2].map(step => (
        <g key={step} transform={`translate(${step * 26 + 22} ${step % 2 ? 0 : 15}) rotate(90) scale(0.44)`} opacity={[0.22, 0.38, 0.56][leaving ? 2 - step : step]}>
          <ellipse cx="24" cy="30" rx="11" ry="9" /><circle cx="10" cy="18" r="5.5" /><circle cx="38" cy="18" r="5.5" /><circle cx="17" cy="8" r="5" /><circle cx="31" cy="8" r="5" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Хоосон (empty) төлөвийн нэгдсэн primitive.
 * 💉/👍 гэх мэт hardcode emoji-ийн оронд SVG icon prop-оор дамжуулна.
 */
export default function EmptyState({
  icon,
  title,
  description,
  children,
}: {
  /** SVG icon node (жишээ: <Icon name="vaccine" />) — aria-hidden-той дугуй дэвсгэрт харагдана */
  icon: ReactNode;
  title?: string;
  description?: string;
  /** Нэмэлт агуулга (жишээ: action товч) */
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-mark" aria-hidden="true"><Tracks /><div className="empty-icon">{icon}</div><Tracks leaving /></div>
      {title && <p className="empty-title">{title}</p>}
      {description && <p className="empty-desc">{description}</p>}
      {children}
      <style jsx>{`
        .empty-state {
          text-align: center;
          padding: var(--sp-6) var(--sp-4);
          background: var(--card);
          border: 1px solid var(--line);
          border-radius: var(--r-md);
        }
        @media (max-width: 480px) {
          .empty-state { padding: var(--sp-5) var(--sp-3); }
        }
        .empty-mark { display: flex; align-items: center; justify-content: center; gap: var(--sp-3); margin-bottom: var(--sp-3); color: var(--field-label); }
        .empty-icon {
          flex: none; width: 72px; height: 72px;
          display: flex; align-items: center; justify-content: center;
          background: var(--eyebrow-bg); color: var(--field-label);
          border: 1px solid var(--glass-border); border-radius: 50%;
        }
        @media (max-width: 480px) {
          .empty-icon { width: 64px; height: 64px; }
        }
        .empty-title {
          font-weight: 700; color: var(--ink); font-size: var(--text-lg); margin-bottom: var(--sp-2);
        }
        .empty-desc {
          color: var(--muted); font-size: var(--text-base); line-height: 1.6;
        }
        .empty-desc + :global(*) { margin-top: var(--sp-4); }
      `}</style>
    </div>
  );
}
