import type { ReactNode } from 'react';
import Icon, { type IconName } from './icons';

/** A short piece of advice above a list or a form. Its look is `.notice` in app/globals.css. */
export default function Notice({ icon = 'info', className = '', role, children }: { icon?: IconName; className?: string; role?: 'status'; children: ReactNode }) {
  return (
    <div className={`notice ${className}`.trim()} role={role}>
      <Icon name={icon} size={20} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
