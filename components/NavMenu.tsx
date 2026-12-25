'use client';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import Icon from './ui/icons';
import type { IconName } from './ui/icons';

export interface NavLinkItem { href: string; label: string; icon?: IconName; }

/** A header button that opens a short list of links. */
export default function NavMenu({ id, className, triggerClassName, links, isActive, children }: {
  id: string;
  className: string;
  triggerClassName: string;
  links: NavLinkItem[];
  isActive: (href: string) => boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    function closeOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) close();
    }
    // The header swaps its menus at this width, so an open list must not stay behind.
    const desktop = window.matchMedia?.('(width > 1040px)');
    document.addEventListener('mousedown', closeOutside);
    desktop?.addEventListener('change', close);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      desktop?.removeEventListener('change', close);
    };
  }, [open]);

  return (
    <div
      className={className}
      ref={rootRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }}
    >
      <button type="button" ref={triggerRef} className={triggerClassName} aria-expanded={open} aria-controls={id} onClick={() => setOpen((value) => !value)}>
        {children}
      </button>
      <ul className="nav-menu-list" id={id} hidden={!open}>
        {links.map((link) => (
          <li key={link.href}>
            <Link className="mobile-nav-link" href={link.href} aria-current={isActive(link.href) ? 'page' : undefined} onClick={() => setOpen(false)}>
              {link.icon && <Icon name={link.icon} size={17} aria-hidden="true" />}{link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
