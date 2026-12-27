import { headers } from 'next/headers';
import { isInAppBrowser } from './inAppBrowser';

/** Known on the server, so the page starts with the right one of its two beginnings: the form or signing in. */
export async function reportStartsWithSignIn(searchParams: Promise<Record<string, unknown>>): Promise<boolean> {
  return 'myPetId' in await searchParams || isInAppBrowser((await headers()).get('user-agent') ?? '');
}
