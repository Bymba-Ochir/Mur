'use client';
import { Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { isSeenVisit } from '../lib/listingFilters';

export const SEEN_HREF = '/listings?status=lost&seen=1';

/** Both listing links open one page; only the address says which of them is current. */
function SeenVisit({ children }: { children: (seen: boolean) => ReactNode }) {
  return children(isSeenVisit(useSearchParams().toString()));
}

export function withSeenVisit(children: (seen: boolean) => ReactNode) {
  return <Suspense fallback={children(false)}><SeenVisit>{children}</SeenVisit></Suspense>;
}
