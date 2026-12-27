import { Suspense } from 'react';
import HomePage from './HomePage';
import FirstPhoto from '../components/FirstPhoto';
import { fetchLatestPet } from '../lib/petService';
import { pageMetadata, SITE_DESCRIPTION, SITE_TITLE } from '../lib/siteMetadata';

export const metadata = pageMetadata({ path: '/', title: SITE_TITLE, description: SITE_DESCRIPTION });

// The newest photo travels with the page; its text still comes from the browser's own request.
const latestPhotos = () => fetchLatestPet().then(pet => (pet?.photoURL ? [pet.photoURL] : []), () => []);

export default function Home() {
  return <HomePage firstPhoto={<Suspense fallback={null}><FirstPhoto photos={latestPhotos()} /></Suspense>} />;
}
